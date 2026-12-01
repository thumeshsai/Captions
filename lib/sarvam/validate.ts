import { LANGUAGE_CODES, TRANSCRIBE_MODES, type LanguageCode, type TranscribeMode } from "./types";

export const MAX_CHUNK_BYTES = 1_000_000;
export const MAX_KEYTERMS = 50;
export const MAX_KEYTERM_LENGTH = 64;

export type ValidatedTranscribeInput = {
  file: File;
  chunkIndex: number;
  startSec: number;
  languageCode: LanguageCode;
  mode: TranscribeMode;
  keyterms: string[];
};

export type ValidationResult =
  | { ok: true; value: ValidatedTranscribeInput }
  | { ok: false; status: number; error: string };

function isAllowedMode(value: string): value is TranscribeMode {
  return (TRANSCRIBE_MODES as readonly string[]).includes(value);
}

function isAllowedLanguage(value: string): value is LanguageCode {
  return (LANGUAGE_CODES as readonly string[]).includes(value);
}

function parseKeyterms(value: FormDataEntryValue | null): { ok: true; value: string[] } | { ok: false; error: string } {
  if (value === null || value === "") return { ok: true, value: [] };
  if (typeof value !== "string") return { ok: false, error: "Invalid keyterms format." };

  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return { ok: false, error: "keyterms must be a JSON array." };
  }

  if (!Array.isArray(parsed)) {
    return { ok: false, error: "keyterms must be a JSON array." };
  }

  if (parsed.length > MAX_KEYTERMS) {
    return { ok: false, error: `keyterms cannot include more than ${MAX_KEYTERMS} items.` };
  }

  const cleaned: string[] = [];
  for (const item of parsed) {
    if (typeof item !== "string") {
      return { ok: false, error: "Every keyterm must be a string." };
    }
    const term = item.trim();
    if (!term) continue;
    if (term.length > MAX_KEYTERM_LENGTH) {
      return { ok: false, error: `Keyterms must be ${MAX_KEYTERM_LENGTH} characters or less.` };
    }
    cleaned.push(term);
  }

  return { ok: true, value: cleaned };
}

export function validateTranscribeForm(form: FormData): ValidationResult {
  const file = form.get("file");
  if (!(file instanceof File)) {
    return { ok: false, status: 400, error: "Missing audio file." };
  }

  if (file.size <= 0) {
    return { ok: false, status: 400, error: "Audio file is empty." };
  }

  if (file.size > MAX_CHUNK_BYTES) {
    return { ok: false, status: 400, error: "Audio chunk is too large. Maximum size is 1 MB." };
  }

  const type = (file.type || "").toLowerCase();
  const name = file.name.toLowerCase();
  const looksLikeWav = type.includes("wav") || type === "audio/wave" || type === "audio/x-wav" || name.endsWith(".wav");
  if (!looksLikeWav) {
    return { ok: false, status: 400, error: "Audio chunk must be a WAV file." };
  }

  const chunkIndexRaw = form.get("chunkIndex");
  const startSecRaw = form.get("startSec");
  const modeRaw = form.get("mode");
  const languageRaw = form.get("language_code");

  const chunkIndex = typeof chunkIndexRaw === "string" ? Number(chunkIndexRaw) : NaN;
  const startSec = typeof startSecRaw === "string" ? Number(startSecRaw) : NaN;

  if (!Number.isInteger(chunkIndex) || chunkIndex < 0) {
    return { ok: false, status: 400, error: "Invalid chunkIndex." };
  }

  if (!Number.isFinite(startSec) || startSec < 0) {
    return { ok: false, status: 400, error: "Invalid startSec." };
  }

  if (typeof modeRaw !== "string" || !isAllowedMode(modeRaw)) {
    return { ok: false, status: 400, error: "Invalid transcription mode." };
  }

  if (typeof languageRaw !== "string" || !isAllowedLanguage(languageRaw)) {
    return { ok: false, status: 400, error: "Invalid language code." };
  }

  const keytermsResult = parseKeyterms(form.get("keyterms"));
  if (!keytermsResult.ok) {
    return { ok: false, status: 400, error: keytermsResult.error };
  }

  return {
    ok: true,
    value: {
      file,
      chunkIndex,
      startSec,
      languageCode: languageRaw,
      mode: modeRaw,
      keyterms: keytermsResult.value,
    },
  };
}
