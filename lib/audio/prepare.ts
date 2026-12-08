import { MAX_CHUNK_SECONDS, MAX_MEDIA_BYTES, MAX_MEDIA_SECONDS, TARGET_SAMPLE_RATE } from "./constants";
import { planChunksForSamples, splitSamplesByPlans } from "./chunking";
import { decodeAndResampleToMono16k } from "./decode";
import { createWavBlob } from "./wav";
import type { AudioChunk, DecodedAudio } from "./types";
import { downsamplePeaks } from "@/lib/timeline/waveform";

export type PrepareAudioOptions = {
  maxDurationSec?: number;
  maxBytes?: number;
};

export class AudioPrepareError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AudioPrepareError";
  }
}

export function assertMediaConstraints(file: Blob, options: PrepareAudioOptions = {}): void {
  const maxBytes = options.maxBytes ?? MAX_MEDIA_BYTES;
  const maxDurationSec = options.maxDurationSec ?? MAX_MEDIA_SECONDS;

  if (file.size <= 0) {
    throw new AudioPrepareError("That file is empty. Pick a clip with some audio in it.");
  }

  if (file.size > maxBytes) {
    throw new AudioPrepareError("That file is too large. Use a clip under 200 MB.");
  }

  if (!Number.isFinite(maxDurationSec) || maxDurationSec <= 0) {
    throw new AudioPrepareError("Invalid duration limit.");
  }
}

export function buildChunksFromSamples(samples: Float32Array, sampleRate = TARGET_SAMPLE_RATE): AudioChunk[] {
  const plans = planChunksForSamples(samples, sampleRate, MAX_CHUNK_SECONDS);
  const parts = splitSamplesByPlans(samples, plans);

  return plans.map((plan, i) => ({
    index: plan.index,
    startSec: plan.startSec,
    durationSec: plan.durationSec,
    wav: createWavBlob(parts[i], sampleRate),
  }));
}

/**
 * Decode, resample, silence-chunk, and WAV-encode a local media file.
 * Everything happens in the browser; no media is uploaded by this function.
 */
export async function prepareAudioChunks(
  file: File,
  options: PrepareAudioOptions = {},
): Promise<{ decoded: DecodedAudio; chunks: AudioChunk[]; peaks: number[] }> {
  assertMediaConstraints(file, options);

  const decoded = await decodeAndResampleToMono16k(file);
  const maxDurationSec = options.maxDurationSec ?? MAX_MEDIA_SECONDS;

  if (decoded.durationSec > maxDurationSec) {
    throw new AudioPrepareError("That clip is longer than 3 minutes. Trim it and try again.");
  }

  const chunks = buildChunksFromSamples(decoded.samples, decoded.sampleRate);

  // Defensive size guard - 28s 16kHz mono PCM16 should be ~896KB.
  for (const chunk of chunks) {
    if (chunk.wav.size > 1_000_000) {
      throw new AudioPrepareError(
        "An audio chunk was too large to transcribe. Try a shorter or simpler clip.",
      );
    }
  }

  return { decoded, chunks, peaks: downsamplePeaks(decoded.samples, 1000) };
}
