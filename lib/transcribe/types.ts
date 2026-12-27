import type { AudioChunk } from "@/lib/audio/types";
import type { LanguageCode, NormalizedChunkResult, TranscribeMode, TranscriptItem } from "@/lib/sarvam/types";

export type ChunkStatus = "pending" | "running" | "done" | "error";

export type ChunkState = {
  chunkIndex: number;
  startSec: number;
  durationSec: number;
  status: ChunkStatus;
  error: string | null;
  attempt: number;
  result: NormalizedChunkResult | null;
};

export type TranscriptionProgress = {
  totalChunks: number;
  completedChunks: number;
  failedChunks: number;
  runningChunks: number;
  /** Items from all successful chunks, merged in time order. */
  items: TranscriptItem[];
  chunks: ChunkState[];
};

export type TranscribeOrchestrationOptions = {
  file: File;
  chunks: AudioChunk[];
  languageCode: LanguageCode;
  mode: TranscribeMode;
  keyterms: string[];
  /** Max concurrent chunk requests. Defaults to 3. */
  concurrency?: number;
  /** Retries after the initial attempt, for retryable errors. Defaults to 2. */
  maxRetries?: number;
  signal?: AbortSignal;
  /** Reserved generation credit id (required by server for billable generation). */
  generationId?: string;
  onProgress?: (progress: TranscriptionProgress) => void;
};

export type TranscribeOrchestrationResult = {
  items: TranscriptItem[];
  chunks: ChunkState[];
  /** Retry one failed chunk. Resolves after the chunk settles. */
  retryChunk: (chunkIndex: number) => Promise<void>;
  /** Abort in-flight requests. */
  abort: () => void;
};
