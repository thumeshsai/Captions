import { SarvamApiError, type SarvamTranscriptResponse, type TranscriptItem, type TranscribeMode } from "./types";

export function granularityForMode(mode: TranscribeMode): "word" | "segment" {
  return mode === "translate" ? "segment" : "word";
}

function asFiniteNumber(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return value;
}

function normalizeText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function offsetTime(value: number | null, offsetSec: number): number | null {
  if (value === null) return null;
  const offset = value + offsetSec;
  // Guard against tiny float noise while preserving millisecond precision.
  return Math.round(offset * 1000) / 1000;
}

export function interpolateNullTimings(items: TranscriptItem[]): TranscriptItem[] {
  if (items.length === 0) return items;
  const out = items.map((item) => ({ ...item }));

  let i = 0;
  while (i < out.length) {
    const startMissing = out[i].start === null;
    const endMissing = out[i].end === null;
    if (!startMissing && !endMissing) {
      i += 1;
      continue;
    }

    let j = i;
    while (j < out.length && (out[j].start === null || out[j].end === null)) j += 1;

    const prevEnd = i > 0 && out[i - 1].end !== null ? (out[i - 1].end as number) : null;
    const nextStart = j < out.length && out[j].start !== null ? (out[j].start as number) : null;
    const gapStart = prevEnd ?? (nextStart !== null ? Math.max(0, nextStart - (j - i) * 0.3) : 0);
    const gapEnd = nextStart ?? gapStart + (j - i) * 0.3;
    const span = Math.max(0.001, gapEnd - gapStart);
    const count = j - i;
    const step = span / count;

    for (let k = 0; k < count; k += 1) {
      const item = out[i + k];
      const start = item.start ?? gapStart + step * k;
      let end = item.end ?? start + step;
      if (end <= start) end = start + 0.001;
      out[i + k] = { ...item, start, end };
    }

    i = j;
  }

  // Final monotonic guard after interpolation.
  let cursor = 0;
  for (let k = 0; k < out.length; k += 1) {
    const item = out[k];
    let start = item.start ?? cursor;
    let end = item.end ?? start + 0.001;
    if (start < cursor) start = cursor;
    if (end <= start) end = start + 0.001;
    out[k] = { ...item, start, end };
    cursor = end;
  }

  return out;
}

function normalizeItems(raw: unknown, offsetSec: number): TranscriptItem[] {
  if (!Array.isArray(raw)) return [];

  const items: TranscriptItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;
    const text = normalizeText(record.text);
    if (!text) continue;

    const start = asFiniteNumber(record.start);
    const end = asFiniteNumber(record.end);

    items.push({
      text,
      start: offsetTime(start, offsetSec),
      end: offsetTime(end, offsetSec),
    });
  }

  return interpolateNullTimings(items);
}

function normalizeLegacyTimestamps(raw: unknown, offsetSec: number): TranscriptItem[] {
  if (!raw || typeof raw !== "object") return [];
  const record = raw as Record<string, unknown>;
  const words = Array.isArray(record.words) ? record.words : null;
  const starts = Array.isArray(record.start_time_seconds) ? record.start_time_seconds : null;
  const ends = Array.isArray(record.end_time_seconds) ? record.end_time_seconds : null;
  if (!words || !starts || !ends) return [];

  const count = Math.min(words.length, starts.length, ends.length);
  const items: TranscriptItem[] = [];
  for (let i = 0; i < count; i += 1) {
    const text = normalizeText(words[i]);
    if (!text) continue;
    items.push({
      text,
      start: offsetTime(asFiniteNumber(starts[i]), offsetSec),
      end: offsetTime(asFiniteNumber(ends[i]), offsetSec),
    });
  }
  return interpolateNullTimings(items);
}

export function normalizeSarvamResponse(
  response: unknown,
  mode: TranscribeMode,
  offsetSec: number,
): { items: TranscriptItem[]; granularity: "word" | "segment" } {
  if (!response || typeof response !== "object") {
    throw new SarvamApiError("Invalid response from transcription service.", 502);
  }

  const data = response as SarvamTranscriptResponse;
  const granularity = granularityForMode(mode);

  const primary = granularity === "word" ? data.words : data.segments;
  let items = normalizeItems(primary, offsetSec);

  // Defensive fallback for older/unexpected shapes.
  if (items.length === 0) {
    items = normalizeLegacyTimestamps(data.timestamps, offsetSec);
  }

  // Translate mode can return segments; if unavailable, fall back to transcript text
  // so the user gets content rather than a silent failure.
  if (items.length === 0 && typeof data.transcript === "string" && data.transcript.trim()) {
    items = [
      {
        text: data.transcript.trim(),
        start: offsetSec,
        end: null,
      },
    ];
  }

  return { items, granularity };
}

export function parseSarvamError(response: unknown): { message: string; code?: string; requestId?: string | null } {
  if (!response || typeof response !== "object") {
    return { message: "Transcription service returned an error." };
  }

  const record = response as Record<string, unknown>;
  const error = record.error && typeof record.error === "object" ? (record.error as Record<string, unknown>) : null;
  const message =
    (error && typeof error.message === "string" && error.message) ||
    (typeof record.message === "string" && record.message) ||
    "Transcription service returned an error.";
  const code = error && typeof error.code === "string" ? error.code : undefined;
  const requestId =
    error && (typeof error.request_id === "string" || error.request_id === null)
      ? (error.request_id as string | null)
      : undefined;

  return { message, code, requestId };
}
