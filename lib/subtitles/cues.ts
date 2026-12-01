import type { TranscriptItem, TimestampGranularity } from "@/lib/sarvam/types";
import { CAPTION_CONFIG } from "./config";
import { alignCueWords, distributeWordTimings } from "./karaoke";
import { graphemeCount, normalizeWhitespace } from "./text";
import type { Cue, CueBuildOptions, CueWord, WordsPerLine } from "./types";

const DEFAULT_OPTIONS: Required<CueBuildOptions> = {
  wordsPerLine: CAPTION_CONFIG.maxWords as WordsPerLine,
  maxCharsPerLine: CAPTION_CONFIG.maxChars,
  maxLines: 1,
  pauseBreakSec: CAPTION_CONFIG.pauseThresholdSec,
  minCueDurationSec: CAPTION_CONFIG.minDurationSec,
  maxCueDurationSec: CAPTION_CONFIG.maxChunkDurationSec,
  minGapSec: 0,
  gapCloseSec: CAPTION_CONFIG.gapCloseSec,
  captionOffsetSeconds: CAPTION_CONFIG.captionOffsetSeconds,
};

function endsChunkPunctuation(value: string): boolean {
  return /[.,?!;:।]$/.test(value.trim());
}

type TimedItem = {
  text: string;
  start: number;
  end: number;
};

type CueDraft = {
  start: number;
  end: number;
  lines: string[];
  words?: CueWord[];
};

function toTimedItems(items: TranscriptItem[]): TimedItem[] {
  const cleaned = items
    .map((item) => ({ ...item, text: normalizeWhitespace(item.text) }))
    .filter((item) => item.text.length > 0)
    .sort((a, b) => {
      const as = typeof a.start === "number" ? a.start : Number.POSITIVE_INFINITY;
      const bs = typeof b.start === "number" ? b.start : Number.POSITIVE_INFINITY;
      return as - bs;
    });

  const timed: TimedItem[] = [];
  let cursor = 0;
  for (const item of cleaned) {
    let start = typeof item.start === "number" ? item.start : cursor;
    let end = typeof item.end === "number" ? item.end : start + 0.4;
    if (!Number.isFinite(start)) start = cursor;
    if (!Number.isFinite(end)) end = start + 0.4;
    // Keep the service's word start. Overlapping ASR words are common, and
    // pushing starts forward is what makes karaoke highlighting feel late.
    if (end < start) end = start + 0.001;
    const offset = CAPTION_CONFIG.captionOffsetSeconds;
    start = Math.max(0, start + offset);
    end = Math.max(start + 0.001, end + offset);
    timed.push({ text: item.text, start, end });
    cursor = end;
  }
  return timed;
}

function splitTextToLines(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const words = normalizeWhitespace(text).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let current = "";

  const pushCurrent = () => {
    if (current) {
      lines.push(current);
      current = "";
    }
  };

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (graphemeCount(candidate) <= maxCharsPerLine) {
      current = candidate;
      continue;
    }

    if (current) {
      pushCurrent();
      if (lines.length >= maxLines) {
        // Overflow: append remaining words to last line as best effort; caller may split further.
        lines[maxLines - 1] = `${lines[maxLines - 1]} ${word}`.trim();
        continue;
      }
      if (graphemeCount(word) <= maxCharsPerLine) {
        current = word;
      } else {
        // Hard-break very long token by graphemes.
        lines.push(...hardBreakToken(word, maxCharsPerLine, maxLines - lines.length));
      }
      continue;
    }

    lines.push(...hardBreakToken(word, maxCharsPerLine, maxLines - lines.length));
  }

  if (current && lines.length < maxLines) lines.push(current);
  else if (current && lines.length >= maxLines) {
    lines[maxLines - 1] = `${lines[maxLines - 1]} ${current}`.trim();
  }

  return lines.slice(0, maxLines).map((l) => l.trim()).filter(Boolean);
}

function hardBreakToken(token: string, maxCharsPerLine: number, maxLines: number): string[] {
  const chars = Array.from(token); // fallback; grapheme split better
  const segments =
    typeof Intl !== "undefined" && "Segmenter" in Intl
      ? Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(token), (s) => s.segment)
      : chars;
  const lines: string[] = [];
  let current = "";
  for (const g of segments) {
    if (graphemeCount(current + g) <= maxCharsPerLine) {
      current += g;
    } else {
      if (current) lines.push(current);
      current = g;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

export function buildCues(
  items: TranscriptItem[],
  granularity: TimestampGranularity,
  options: CueBuildOptions = {},
): Cue[] {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const timed = toTimedItems(items);
  if (timed.length === 0) return [];

  const drafts =
    granularity === "segment"
      ? buildFromSegments(timed, opts)
      : buildFromWords(timed, opts);

  const normalized = normalizeCueTimings(drafts, opts);
  return normalized.map((cue, index) => {
    const text = cue.lines.join("\n");
    return {
      id: `cue-${index + 1}`,
      start: cue.start,
      end: cue.end,
      text,
      words: alignCueWords({
        id: `cue-${index + 1}`,
        start: cue.start,
        end: cue.end,
        text,
        words: cue.words,
      }),
    };
  });
}

function buildFromWords(items: TimedItem[], opts: Required<CueBuildOptions>): CueDraft[] {
  const drafts: CueDraft[] = [];
  let current: TimedItem[] = [];

  const flush = () => {
    if (current.length === 0) return;
    drafts.push({
      start: current[0].start,
      end: current[current.length - 1].end,
      lines: [current.map((word) => word.text).join(" ")],
      words: current.map((word) => ({ text: word.text, start: word.start, end: word.end })),
    });
    current = [];
  };

  for (const word of items) {
    if (current.length > 0) {
      const prev = current[current.length - 1];
      const candidate = `${current.map((item) => item.text).join(" ")} ${word.text}`;
      const gap = word.start - prev.end;
      const wouldLast = word.end - current[0].start;

      if (
        current.length >= opts.wordsPerLine ||
        graphemeCount(candidate) > opts.maxCharsPerLine ||
        gap > opts.pauseBreakSec ||
        endsChunkPunctuation(prev.text) ||
        wouldLast > opts.maxCueDurationSec
      ) {
        flush();
      }
    }

    // Oversized single tokens still become their own chunk.
    if (graphemeCount(word.text) > opts.maxCharsPerLine && current.length === 0) {
      drafts.push({
        start: word.start,
        end: word.end,
        lines: [word.text],
        words: [{ text: word.text, start: word.start, end: word.end }],
      });
      continue;
    }

    current.push(word);
  }

  flush();
  return drafts.filter((draft) => draft.lines.length > 0);
}

function buildFromSegments(items: TimedItem[], opts: Required<CueBuildOptions>): CueDraft[] {
  const drafts: CueDraft[] = [];

  for (const segment of items) {
    const text = normalizeWhitespace(segment.text);
    if (!text) continue;
    const duration = Math.max(0, segment.end - segment.start);
    const maxCueDuration = opts.maxCueDurationSec;
    const minPiecesByDuration =
      duration <= maxCueDuration ? 1 : Math.ceil(duration / maxCueDuration);
    const textPiecesByChars = splitSegmentText(text, opts.maxCharsPerLine, opts.maxLines);
    const targetPieces = Math.max(minPiecesByDuration, textPiecesByChars.length);

    const pieces =
      targetPieces > textPiecesByChars.length
        ? splitSegmentTextEqually(text, targetPieces)
        : textPiecesByChars;
    const totalChars = Math.max(1, pieces.reduce((sum, p) => sum + graphemeCount(p), 0));
    let cursor = segment.start;

    for (let i = 0; i < pieces.length; i += 1) {
      const piece = pieces[i];
      const isLast = i === pieces.length - 1;
      const pieceChars = graphemeCount(piece);
      const pieceDuration = isLast ? segment.end - cursor : duration * (pieceChars / totalChars);
      const end = isLast ? segment.end : Math.min(segment.end, cursor + pieceDuration);
      const cueEnd = Math.max(end, cursor);
      drafts.push({
        start: cursor,
        end: cueEnd,
        lines: splitTextToLines(piece, opts.maxCharsPerLine, opts.maxLines),
        words: distributeWordTimings(piece, cursor, cueEnd),
      });
      cursor = end;
    }
  }

  return drafts.filter((d) => d.lines.length > 0);
}

function splitSegmentTextEqually(text: string, targetPieces: number): string[] {
  const words = normalizeWhitespace(text).split(/\s+/).filter(Boolean);
  if (words.length === 0 || targetPieces <= 1) return words.length ? [text] : [];
  const pieces: string[] = [];
  const base = Math.floor(words.length / targetPieces);
  const remainder = words.length % targetPieces;
  let index = 0;
  for (let i = 0; i < targetPieces; i += 1) {
    const count = base + (i < remainder ? 1 : 0);
    if (count <= 0) continue;
    pieces.push(words.slice(index, index + count).join(" "));
    index += count;
  }
  return pieces;
}

function splitSegmentText(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const maxChars = maxCharsPerLine * maxLines;
  const words = normalizeWhitespace(text).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const pieces: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (graphemeCount(candidate) <= maxChars) {
      current = candidate;
    } else {
      if (current) pieces.push(current);
      if (graphemeCount(word) <= maxChars) {
        current = word;
      } else {
        // Hard split oversized token.
        const hard = hardBreakToken(word, maxChars, 999);
        for (let i = 0; i < hard.length - 1; i += 1) pieces.push(hard[i]);
        current = hard[hard.length - 1] ?? "";
      }
    }
  }
  if (current) pieces.push(current);
  return pieces;
}

function normalizeCueTimings(drafts: CueDraft[], opts: Required<CueBuildOptions>): CueDraft[] {
  if (drafts.length === 0) return [];

  const cues = drafts.map((draft) => ({
    ...draft,
    start: Math.max(0, draft.start),
    end: Math.max(0, draft.end),
  }));

  for (let i = 0; i < cues.length; i += 1) {
    const cue = cues[i];
    const next = cues[i + 1];

    if (cue.end <= cue.start) cue.end = cue.start + 0.001;

    const gapToNext = next ? next.start - cue.end : Number.POSITIVE_INFINITY;
    if (next && gapToNext > 0 && gapToNext < opts.gapCloseSec) {
      cue.end = next.start;
    }

    if (cue.end - cue.start < opts.minCueDurationSec) {
      const maxEnd = next ? next.start : cue.start + opts.minCueDurationSec;
      cue.end = Math.min(cue.start + opts.minCueDurationSec, maxEnd);
    }

    if (cue.end - cue.start > opts.maxCueDurationSec) {
      cue.end = cue.start + opts.maxCueDurationSec;
    }

    if (next && cue.end > next.start) {
      cue.end = next.start;
    }

    if (cue.end <= cue.start) {
      cue.end = Math.min(cue.start + 0.001, next ? next.start : cue.start + 0.001);
    }
  }

  return cues.filter((cue) => cue.end > cue.start && cue.lines.join("").trim().length > 0);
}

export function buildCuesFromItems(
  items: TranscriptItem[],
  granularity: TimestampGranularity,
  wordsPerLine: WordsPerLine = CAPTION_CONFIG.maxWords as WordsPerLine,
): Cue[] {
  return buildCues(items, granularity, { wordsPerLine });
}
