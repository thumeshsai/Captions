import { graphemeCount } from "./text";
import type { Cue, CueWord } from "./types";

/** Whitespace-normalized tokens used for both rendering and timing alignment. */
export function tokenizeCaptionWords(text: string): string[] {
  return text.split(/\s+/).map((token) => token.trim()).filter(Boolean);
}

const MAX_TIME_SEC = 180;

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function safeRange(cue: Pick<Cue, "start" | "end">): { start: number; end: number } {
  const start = Number.isFinite(cue.start) ? Math.max(0, cue.start) : 0;
  const rawEnd = Number.isFinite(cue.end) ? cue.end : start + 0.4;
  return { start, end: Math.max(start + 0.001, rawEnd) };
}

/** Spread a cue's duration across its words, weighted by grapheme length. */
export function distributeWordTimings(text: string, start: number, end: number): CueWord[] {
  const words = tokenizeCaptionWords(text);
  if (words.length === 0) return [];

  const range = safeRange({ start, end });
  const duration = range.end - range.start;
  const weights = words.map((word) => Math.max(1, graphemeCount(word)));
  const total = weights.reduce((sum, weight) => sum + weight, 0);

  let cursor = range.start;
  return words.map((word, index) => {
    const rawEnd = index === words.length - 1
      ? range.end
      : cursor + duration * (weights[index] / total);
    const wordEnd = Math.max(cursor + 0.001, rawEnd);
    const result: CueWord = { text: word, start: round(cursor), end: round(wordEnd) };
    cursor = wordEnd;
    return result;
  });
}

/**
 * Longest time a word of this length can plausibly take to say. Speech
 * recognizers often stretch a word's end across the pause that follows it,
 * which keeps the highlight stuck on that word while the speaker is silent.
 * Used only to decide what to highlight; stored/exported timings are untouched.
 */
export function maxPlausibleWordSec(text: string): number {
  return Math.max(0.5, 0.25 + 0.09 * graphemeCount(text));
}

/** Sanitize service timings without shifting them to match cue boundaries. */
function normalizeProvidedWord(word: CueWord): CueWord {
  const start = Number.isFinite(word.start) ? Math.max(0, Math.min(MAX_TIME_SEC, word.start)) : 0;
  const rawEnd = Number.isFinite(word.end) ? word.end : start + 0.001;
  const end = Math.max(start + 0.001, Math.min(MAX_TIME_SEC, rawEnd));
  return { text: word.text, start: round(start), end: round(end) };
}

/** Clip an existing word to a sub-range during an explicit split edit. */
function clampWord(word: CueWord, range: { start: number; end: number }): CueWord {
  const start = Number.isFinite(word.start) ? Math.max(range.start, Math.min(range.end, word.start)) : range.start;
  const rawEnd = Number.isFinite(word.end) ? word.end : start + 0.001;
  const end = Math.max(start + 0.001, Math.min(range.end, rawEnd));
  return { text: word.text, start: round(start), end: round(end) };
}

/**
 * Align timings to the *current* cue text. Edited cues fall back to an even
 * distribution so a manually changed word never inherits a stale timestamp.
 */
export function alignCueWords(cue: Cue): CueWord[] {
  const tokens = tokenizeCaptionWords(cue.text);
  if (tokens.length === 0) return [];

  const range = safeRange(cue);
  const provided = cue.words;
  if (provided && provided.length === tokens.length) {
    return tokens.map((token, index) => normalizeProvidedWord({ ...provided[index], text: token }));
  }

  return distributeWordTimings(cue.text, range.start, range.end);
}

/** Returns the last word currently being spoken, or null during gaps. */
export function findActiveWordIndex(words: CueWord[], timeSec: number): number | null {
  if (!Number.isFinite(timeSec)) return null;
  for (let i = words.length - 1; i >= 0; i -= 1) {
    const word = words[i];
    if (timeSec >= word.start && timeSec < word.end) return i;
  }
  return null;
}

/** How long the last spoken word stays highlighted once the speaker stops. */
export const HIGHLIGHT_HOLD_SEC = 0.2;

/**
 * Which word to highlight. While a word is spoken it is the active one. In the
 * short gap after it, it stays lit (so the highlight doesn't blink between
 * words). Once the pause outlasts the hold time the highlight turns off, and
 * it never jumps ahead to a word that has not started yet.
 */
export function findHighlightIndex(
  words: CueWord[],
  timeSec: number,
  holdSec = HIGHLIGHT_HOLD_SEC,
): number | null {
  if (!Number.isFinite(timeSec)) return null;

  const spokenEnd = (word: CueWord) => Math.min(word.end, word.start + maxPlausibleWordSec(word.text));

  let lastSpoken: number | null = null;
  for (let i = 0; i < words.length; i += 1) {
    if (words[i].start <= timeSec) lastSpoken = i;
    else break;
  }
  if (lastSpoken === null) return null;

  const end = spokenEnd(words[lastSpoken]);
  return timeSec < end + holdSec ? lastSpoken : null;
}

/** True when one of the cue's words is being spoken at this time. */
export function hasActiveWord(cue: Cue, timeSec: number): boolean {
  if (!Number.isFinite(timeSec) || !cue.words) return false;
  return cue.words.some((word) => timeSec >= word.start && timeSec < word.end);
}

/** Recompute word timings after a cue patch (text and/or timing edits). */
export function cueWithAlignedWords(cue: Cue): Cue {
  return { ...cue, words: alignCueWords(cue) };
}

/**
 * Apply a timeline edit. If the cue start moved, its word timings move with it;
 * otherwise the service's original word times are preserved exactly.
 */
export function applyCuePatch(cue: Cue, patch: Partial<Cue>): Cue {
  const explicitWords = patch.words;
  const shift = patch.start !== undefined && Number.isFinite(patch.start)
    ? patch.start - cue.start
    : 0;
  const words = explicitWords ?? (shift !== 0 && cue.words
    ? cue.words.map((word) => ({
        ...word,
        start: round(Math.max(0, word.start + shift)),
        end: round(Math.max(0, word.end + shift)),
      }))
    : cue.words);

  return cueWithAlignedWords({ ...cue, ...patch, words });
}

/** Split existing word timings into a sub-range, or synthesize them. */
export function wordsForTextRange(cue: Cue, text: string, start: number, end: number): CueWord[] {
  const tokens = tokenizeCaptionWords(text);
  if (tokens.length === 0) return [];

  const range = safeRange({ start, end });
  const source = cue.words && cue.words.length > 0
    ? cue.words.map((word) => clampWord(word, range)).filter((word) => word.end > range.start && word.start < range.end)
    : [];

  if (source.length === tokens.length) {
    return tokens.map((token, index) => ({ ...source[index], text: token }));
  }

  return distributeWordTimings(text, range.start, range.end);
}