export const TRANSCRIBE_MODES = ["transcribe", "codemix", "translit", "translate"] as const;
export type TranscribeMode = (typeof TRANSCRIBE_MODES)[number];

export const LANGUAGE_CODES = [
  "unknown",
  "te-IN",
  "hi-IN",
  "en-IN",
  "ta-IN",
  "kn-IN",
  "ml-IN",
] as const;
export type LanguageCode = (typeof LANGUAGE_CODES)[number];

export type TimestampGranularity = "word" | "segment";

export type TranscriptItem = {
  text: string;
  /** Seconds from original media start; null when the provider could not time this item. */
  start: number | null;
  /** Seconds from original media start; null when the provider could not time this item. */
  end: number | null;
};

export type NormalizedChunkResult = {
  chunkIndex: number;
  startSec: number;
  items: TranscriptItem[];
  granularity: TimestampGranularity;
};

export type SarvamWordTimestamp = {
  text?: unknown;
  start?: unknown;
  end?: unknown;
};

export type SarvamSegmentTimestamp = {
  text?: unknown;
  start?: unknown;
  end?: unknown;
};

export type SarvamTranscriptResponse = {
  request_id?: unknown;
  transcript?: unknown;
  language_code?: unknown;
  words?: unknown;
  segments?: unknown;
  timestamps?: unknown;
  language_probability?: unknown;
  error?: unknown;
};

export type SarvamErrorDetails = {
  message?: unknown;
  code?: unknown;
  request_id?: unknown;
};

export class SarvamApiError extends Error {
  status: number;
  code?: string;
  requestId?: string | null;

  constructor(message: string, status: number, opts?: { code?: string; requestId?: string | null }) {
    super(message);
    this.name = "SarvamApiError";
    this.status = status;
    this.code = opts?.code;
    this.requestId = opts?.requestId;
  }
}
