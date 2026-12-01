export const CAPTION_CONFIG = {
  /** Maximum words per caption chunk. */
  maxWords: 3,
  /** Soft maximum graphemes/characters per chunk. */
  maxChars: 20,
  /** Maximum chunk duration in seconds. */
  maxChunkDurationSec: 1.6,
  /** Break when gap to next word exceeds this. */
  pauseThresholdSec: 0.15,
  /** Minimum on-screen time; never overlaps next chunk. */
  minDurationSec: 0.3,
  /** Close tiny gaps to avoid flicker. */
  gapCloseSec: 0.1,
  /** Global timing correction applied to every start/end. */
  captionOffsetSeconds: 0,
} as const;

export type CaptionConfig = typeof CAPTION_CONFIG;
