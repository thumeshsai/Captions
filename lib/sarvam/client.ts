import { normalizeSarvamResponse, parseSarvamError } from "./normalize";
import {
  SarvamApiError,
  type NormalizedChunkResult,
  type LanguageCode,
  type TranscribeMode,
} from "./types";
import { granularityForMode } from "./normalize";

const SARVAM_ENDPOINT = "https://api.sarvam.ai/speech-to-text";
const SARVAM_TIMEOUT_MS = 45_000;

export type TranscribeChunkInput = {
  file: Blob;
  chunkIndex: number;
  startSec: number;
  languageCode: LanguageCode;
  mode: TranscribeMode;
  keyterms: string[];
};

function getApiKey(): string {
  const key = process.env.SARVAM_API_KEY?.trim();
  if (!key) {
    throw new SarvamApiError(
      "Transcription is not configured. Add SARVAM_API_KEY on the server.",
      500,
    );
  }
  return key;
}

export async function transcribeChunk(input: TranscribeChunkInput): Promise<NormalizedChunkResult> {
  const apiKey = getApiKey();
  const granularity = granularityForMode(input.mode);

  const form = new FormData();
  form.append("file", input.file, `chunk-${input.chunkIndex}.wav`);
  form.append("model", "saaras:v4");
  form.append("mode", input.mode);
  form.append("language_code", input.languageCode);
  form.append("timestamp_granularity", granularity);
  if (input.keyterms.length > 0) {
    form.append("keyterms", JSON.stringify(input.keyterms));
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SARVAM_TIMEOUT_MS);

  let response: Response;
  let payload: unknown = null;
  try {
    response = await fetch(SARVAM_ENDPOINT, {
      method: "POST",
      headers: {
        "api-subscription-key": apiKey,
      },
      body: form,
      cache: "no-store",
      signal: controller.signal,
    });
    payload = await response.json().catch(() => null);
  } catch {
    if (controller.signal.aborted) {
      throw new SarvamApiError("The transcription service timed out. Please retry.", 504);
    }
    throw new SarvamApiError("Could not reach the transcription service. Check your connection.", 502);
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    const parsed = parseSarvamError(payload);
    const message = mapSarvamErrorMessage(response.status, parsed.message);
    throw new SarvamApiError(message, response.status, {
      code: parsed.code,
      requestId: parsed.requestId,
    });
  }

  const normalized = normalizeSarvamResponse(payload, input.mode, input.startSec);

  return {
    chunkIndex: input.chunkIndex,
    startSec: input.startSec,
    items: normalized.items,
    granularity: normalized.granularity,
  };
}

function mapSarvamErrorMessage(status: number, fallback: string): string {
  if (status === 400) return fallback || "The transcription request was invalid.";
  if (status === 401 || status === 403) return "Transcription authentication failed. Check the server API key.";
  if (status === 429) return "Transcription rate limit reached. Please wait a moment and retry.";
  if (status >= 500) return "The transcription service is temporarily unavailable. Please retry.";
  return fallback || "Transcription failed.";
}
