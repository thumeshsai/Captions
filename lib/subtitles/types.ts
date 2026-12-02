export type CueWord = {
  text: string;
  /** Start time in seconds. */
  start: number;
  /** End time in seconds. */
  end: number;
};

export type Cue = {
  id: string;
  /** Start time in seconds. */
  start: number;
  /** End time in seconds. */
  end: number;
  /** One line of text; legacy multi-line cues are still rendered and exported. */
  text: string;
  /** Optional word timings used by the karaoke overlay. */
  words?: CueWord[];
};

export type WordsPerLine = 1 | 2 | 3;

export type CueBuildOptions = {
  wordsPerLine?: WordsPerLine;
  /** Max graphemes per line/chunk. */
  maxCharsPerLine?: number;
  /** Max lines per cue. */
  maxLines?: number;
  /** Pause gap (seconds) that forces a break. */
  pauseBreakSec?: number;
  /** Scale the pause threshold to the speaker's pace (default true). */
  adaptivePause?: boolean;
  /** Minimum cue duration in seconds. */
  minCueDurationSec?: number;
  /** Maximum cue duration in seconds. */
  maxCueDurationSec?: number;
  /** Minimum gap between cues in seconds. */
  minGapSec?: number;
  /** Close gaps smaller than this to the next cue start. */
  gapCloseSec?: number;
  /** Global offset applied to every start/end (seconds). */
  captionOffsetSeconds?: number;
};