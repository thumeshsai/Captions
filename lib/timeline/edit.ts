import {
  cueWithAlignedWords,
  distributeWordTimings,
  hasActiveWord,
  wordsForTextRange,
} from "../subtitles/karaoke";
import type { Cue } from "@/lib/subtitles/types";

export type TimeValidation = {
  startValid: boolean;
  endValid: boolean;
  overlap: boolean;
};

export function roundTime(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 1000) / 1000;
}

export function validateTimes(cues: Cue[]): Record<string, TimeValidation> {
  const output: Record<string, TimeValidation> = {};
  const sorted = cues.slice().sort((a, b) => a.start - b.start);

  sorted.forEach((cue, i) => {
    const prev = sorted[i - 1];
    const next = sorted[i + 1];
    output[cue.id] = {
      startValid: Number.isFinite(cue.start) && Number.isFinite(cue.end) && cue.start >= 0 && cue.start < cue.end,
      endValid: Number.isFinite(cue.end) && cue.end <= 180,
      overlap: Boolean((next && cue.end > next.start) || (prev && prev.end > cue.start)),
    };
  });

  return output;
}

export function nudgeCue(cues: Cue[], id: string, deltaSec: number): Cue[] {
  return cues.map((cue) => {
    if (cue.id !== id) return cue;
    return cueWithAlignedWords({
      ...cue,
      start: roundTime(Math.max(0, cue.start + deltaSec)),
      end: roundTime(Math.max(0, cue.end + deltaSec)),
      words: cue.words?.map((word) => ({
        ...word,
        start: roundTime(Math.max(0, word.start + deltaSec)),
        end: roundTime(Math.max(0, word.end + deltaSec)),
      })),
    });
  });
}

export function splitCue(cues: Cue[], id: string): Cue[] {
  const index = cues.findIndex((cue) => cue.id === id);
  if (index === -1) return cues;
  const cue = cues[index];
  const duration = cue.end - cue.start;
  if (duration <= 0.4) return cues;

  const midpoint = roundTime(cue.start + duration / 2);
  const lines = cue.text.split("\n");
  const splitAt = lines.length > 1 ? 1 : 0;
  const firstText = splitAt === 1 ? lines[0].trim() : cue.text.trim();
  const secondText = splitAt === 1 ? lines.slice(1).join(" ").trim() : cue.text.trim();
  if (!firstText || !secondText) return cues;

  const secondId = `${cue.id}-b${Date.now().toString(36)}`;
  const sourceWords = cue.words ?? distributeWordTimings(cue.text, cue.start, cue.end);
  const source: Cue = { ...cue, words: sourceWords };
  const first: Cue = {
    ...cue,
    end: midpoint,
    text: firstText,
    words: wordsForTextRange(source, firstText, cue.start, midpoint),
  };
  const second: Cue = {
    ...cue,
    id: secondId,
    start: midpoint,
    text: secondText,
    words: wordsForTextRange(source, secondText, midpoint, cue.end),
  };
  const result = cues.slice();
  result.splice(index, 1, first, second);
  return result;
}

export function moveCue(cues: Cue[], id: string, direction: -1 | 1): Cue[] {
  const index = cues.findIndex((cue) => cue.id === id);
  const target = index + direction;
  if (index === -1 || target < 0 || target >= cues.length) return cues;
  const result = cues.slice();
  [result[index], result[target]] = [result[target], result[index]];
  return result;
}

export function mergeCueWithNext(cues: Cue[], id: string): Cue[] {
  const index = cues.findIndex((cue) => cue.id === id);
  if (index === -1 || index >= cues.length - 1) return cues;
  const cue = cues[index];
  const next = cues[index + 1];
  const merged: Cue = cueWithAlignedWords({
    ...cue,
    end: next.end,
    text: `${cue.text.trim()}\n${next.text.trim()}`.trim(),
    words: [
      ...(cue.words ?? distributeWordTimings(cue.text, cue.start, cue.end)),
      ...(next.words ?? distributeWordTimings(next.text, next.start, next.end)),
    ],
  });
  const result = cues.slice();
  result.splice(index, 2, merged);
  return result;
}

export function findActiveCue(cues: Cue[], timeSec: number): Cue | null {
  if (!Number.isFinite(timeSec)) return null;
  // Word timings are authoritative: a cue may have been shortened to avoid an
  // SRT overlap while its final word is still being spoken.
  const wordMatch = cues.find((cue) => hasActiveWord(cue, timeSec));
  if (wordMatch) return wordMatch;
  return cues.find((cue) => timeSec >= cue.start && timeSec < cue.end) ?? null;
}
