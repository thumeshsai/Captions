import type { NormalizedChunkResult } from "@/lib/sarvam/types";
import { getCachedChunkResults, makeTranscriptionCacheKey, setCachedChunkResult } from "./cache";
import { hashFile } from "./hash";
import { mergeChunkResults } from "./merge";
import { runWithConcurrency } from "./pool";
import type { ChunkState, TranscribeOrchestrationOptions, TranscribeOrchestrationResult, TranscriptionProgress } from "./types";

const DEFAULT_CONCURRENCY = 3;
const DEFAULT_MAX_RETRIES = 2;
const RETRY_BASE_MS = 700;

export function isRetryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

export function getBackoffMs(attempt: number, baseMs = RETRY_BASE_MS): number {
  // attempt is 1-based retry count (1 = first retry after initial failure)
  const exp = Math.max(0, attempt - 1);
  return baseMs * 2 ** exp;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(createAbortError());
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      reject(createAbortError());
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function createAbortError(): Error {
  const error = new Error("Transcription cancelled.");
  error.name = "AbortError";
  return error;
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

async function requestChunk(
  chunk: { index: number; startSec: number; wav: Blob },
  options: Pick<TranscribeOrchestrationOptions, "languageCode" | "mode" | "keyterms" | "signal" | "generationId">,
): Promise<NormalizedChunkResult> {
  const form = new FormData();
  form.append("file", chunk.wav, `chunk-${chunk.index}.wav`);
  form.append("chunkIndex", String(chunk.index));
  form.append("startSec", String(chunk.startSec));
  form.append("language_code", options.languageCode);
  form.append("mode", options.mode);
  if (options.generationId) {
    form.append("generationId", options.generationId);
  }
  if (options.keyterms.length > 0) {
    form.append("keyterms", JSON.stringify(options.keyterms));
  }

  const response = await fetch("/api/transcribe", {
    method: "POST",
    body: form,
    signal: options.signal,
  });

  const payload = (await response.json().catch(() => null)) as
    | NormalizedChunkResult
    | { error?: string }
    | null;

  if (!response.ok) {
    const message =
      payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
        ? payload.error
        : "Transcription failed.";
    const error = new Error(message) as Error & { status?: number; retryable?: boolean };
    error.status = response.status;
    error.retryable = isRetryableStatus(response.status);
    throw error;
  }

  return payload as NormalizedChunkResult;
}

function snapshot(chunks: ChunkState[]): TranscriptionProgress {
  const completedChunks = chunks.filter((c) => c.status === "done").length;
  const failedChunks = chunks.filter((c) => c.status === "error").length;
  const runningChunks = chunks.filter((c) => c.status === "running").length;
  return {
    totalChunks: chunks.length,
    completedChunks,
    failedChunks,
    runningChunks,
    items: mergeChunkResults(chunks),
    chunks: chunks.map((c) => ({ ...c })),
  };
}

export async function orchestrateTranscription(
  options: TranscribeOrchestrationOptions,
): Promise<TranscribeOrchestrationResult> {
  const concurrency = options.concurrency ?? DEFAULT_CONCURRENCY;
  const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
  const controller = new AbortController();
  const outerSignal = options.signal;

  const onAbort = () => controller.abort();
  if (outerSignal) {
    if (outerSignal.aborted) controller.abort();
    else outerSignal.addEventListener("abort", onAbort, { once: true });
  }

  const fileHash = await hashFile(options.file);
  const cacheKey = makeTranscriptionCacheKey(fileHash, options.mode, options.languageCode);
  const cached = getCachedChunkResults(cacheKey);

  const states: ChunkState[] = options.chunks.map((chunk) => {
    const cachedResult = cached?.get(chunk.index) ?? null;
    return {
      chunkIndex: chunk.index,
      startSec: chunk.startSec,
      durationSec: chunk.durationSec,
      status: cachedResult ? "done" : "pending",
      error: null,
      attempt: cachedResult ? 1 : 0,
      result: cachedResult,
    };
  });

  const emit = () => {
    options.onProgress?.(snapshot(states));
  };

  emit();

  async function transcribeOne(index: number): Promise<void> {
    const chunk = options.chunks[index];
    const state = states[index];
    if (!chunk || !state) return;

    state.status = "running";
    state.error = null;
    emit();

    let attempt = 0;
    while (true) {
      attempt += 1;
      state.attempt = attempt;
      try {
        const result = await requestChunk(
          { index: chunk.index, startSec: chunk.startSec, wav: chunk.wav },
          {
            languageCode: options.languageCode,
            mode: options.mode,
            keyterms: options.keyterms,
            generationId: options.generationId,
            signal: controller.signal,
          },
        );
        state.status = "done";
        state.result = result;
        state.error = null;
        setCachedChunkResult(cacheKey, chunk.index, result);
        emit();
        return;
      } catch (error) {
        if (isAbortError(error) || controller.signal.aborted) {
          state.status = "error";
          state.error = "Transcription cancelled.";
          emit();
          return;
        }

        const status = (error as Error & { status?: number }).status;
        const retryable = typeof status === "number" ? isRetryableStatus(status) : false;
        const retriesUsed = attempt - 1;
        const message = error instanceof Error ? error.message : "Transcription failed.";

        if (retryable && retriesUsed < maxRetries) {
          state.error = message;
          emit();
          await sleep(getBackoffMs(retriesUsed + 1), controller.signal);
          continue;
        }

        state.status = "error";
        state.error = message;
        emit();
        return;
      }
    }
  }

  const pendingIndexes = states
    .filter((state) => state.status !== "done")
    .map((state) => state.chunkIndex);

  await runWithConcurrency(pendingIndexes, concurrency, async (chunkIndex) => {
    await transcribeOne(chunkIndex);
  });

  const retryChunk = async (chunkIndex: number) => {
    const state = states.find((s) => s.chunkIndex === chunkIndex);
    if (!state || state.status === "running") return;
    state.status = "pending";
    state.error = null;
    state.result = null;
    emit();
    await transcribeOne(chunkIndex);
  };

  const abort = () => controller.abort();

  if (outerSignal) {
    outerSignal.removeEventListener("abort", onAbort);
  }

  return {
    items: mergeChunkResults(states),
    chunks: states.map((s) => ({ ...s })),
    retryChunk,
    abort,
  };
}
