export type AudioChunk = {
  /** Zero-based chunk index in time order. */
  index: number;
  /** Start time relative to the original media, in seconds. */
  startSec: number;
  /** Duration of this chunk, in seconds. */
  durationSec: number;
  /** 16 kHz mono 16-bit PCM WAV ready to send to the API. */
  wav: Blob;
};

export type DecodedAudio = {
  /** 16 kHz mono PCM samples in the [-1, 1] range. */
  samples: Float32Array;
  sampleRate: number;
  durationSec: number;
};

export type ChunkPlan = {
  index: number;
  /** Inclusive sample index in the 16 kHz mono buffer. */
  startSample: number;
  /** Exclusive sample index in the 16 kHz mono buffer. */
  endSample: number;
  startSec: number;
  durationSec: number;
};
