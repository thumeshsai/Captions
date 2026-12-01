import {
  MAX_CHUNK_SECONDS,
  MIN_CHUNK_SECONDS,
  SILENCE_FRAME_MS,
  SILENCE_SEARCH_SECONDS,
  TARGET_SAMPLE_RATE,
} from "./constants";
import type { ChunkPlan } from "./types";

/**
 * Compute RMS for a frame. Returns 0 for empty/out-of-range frames.
 */
export function frameRms(samples: Float32Array, start: number, length: number): number {
  if (length <= 0 || start >= samples.length) return 0;

  const end = Math.min(samples.length, start + length);
  const count = end - start;
  if (count <= 0) return 0;

  let sumSquares = 0;
  for (let i = start; i < end; i += 1) {
    const value = samples[i];
    sumSquares += value * value;
  }

  return Math.sqrt(sumSquares / count);
}

/**
 * Pick the quietest 50ms frame inside [searchStart, searchEnd).
 * Returns the sample index where the next chunk should start (frame start).
 * Falls back to searchEnd when the range is invalid.
 */
export function findQuietCutSample(
  samples: Float32Array,
  searchStartSample: number,
  searchEndSample: number,
  sampleRate = TARGET_SAMPLE_RATE,
  frameMs = SILENCE_FRAME_MS,
): number {
  const start = Math.max(0, Math.min(samples.length, searchStartSample));
  const end = Math.max(start, Math.min(samples.length, searchEndSample));
  const frameSamples = Math.max(1, Math.round((sampleRate * frameMs) / 1000));

  if (end - start < frameSamples) {
    return end;
  }

  let bestSample = start;
  let bestRms = Number.POSITIVE_INFINITY;

  // Walk 50ms frames; include a final partial frame only if it is frame-sized enough
  // to be meaningful, otherwise prefer the last full frame boundary.
  for (let frameStart = start; frameStart + frameSamples <= end; frameStart += frameSamples) {
    const rms = frameRms(samples, frameStart, frameSamples);
    // Prefer later frames when RMS is equal, keeping cuts closer to max window.
    if (rms <= bestRms) {
      bestRms = rms;
      bestSample = frameStart;
    }
  }

  // Ensure we don't return a cut before the search start and we have progress.
  if (bestSample <= start && start + frameSamples <= end) {
    return start;
  }

  return bestSample;
}

/**
 * Plan silence-aware chunk boundaries for 16 kHz mono PCM.
 * Pure and deterministic - suitable for unit tests.
 */
export function planChunks(
  totalSamples: number,
  sampleRate = TARGET_SAMPLE_RATE,
  maxChunkSeconds = MAX_CHUNK_SECONDS,
  minChunkSeconds = MIN_CHUNK_SECONDS,
  searchSeconds = SILENCE_SEARCH_SECONDS,
): ChunkPlan[] {
  if (totalSamples <= 0) return [];
  if (!Number.isInteger(sampleRate) || sampleRate <= 0) {
    throw new Error(`Invalid sample rate: ${sampleRate}`);
  }

  const maxSamples = Math.round(maxChunkSeconds * sampleRate);
  const minSamples = Math.round(minChunkSeconds * sampleRate);
  const searchSamples = Math.round(searchSeconds * sampleRate);
  const plans: ChunkPlan[] = [];

  let startSample = 0;
  let index = 0;

  while (startSample < totalSamples) {
    const remaining = totalSamples - startSample;

    if (remaining <= maxSamples) {
      const endSample = totalSamples;
      plans.push(makePlan(index, startSample, endSample, sampleRate));
      break;
    }

    const windowEnd = Math.min(totalSamples, startSample + maxSamples);
    const searchStart = Math.max(startSample + minSamples, windowEnd - searchSamples);
    // Default cut at window end; actual quiet cut is selected by caller when samples are available.
    const endSample = windowEnd;

    // Placeholder plan; real cut selection happens in planChunksForSamples.
    // Keep this function useful for sample-less planning and tests.
    plans.push(makePlan(index, startSample, endSample, sampleRate));
    index += 1;
    startSample = Math.max(startSample + 1, searchStart);

    // Prevent infinite loop in degenerate configurations.
    if (plans.length > 10_000) {
      throw new Error("Chunk planning exceeded safety limit");
    }
  }

  return plans;
}

/**
 * Plan chunks using actual audio samples to pick quiet cut points.
 */
export function planChunksForSamples(
  samples: Float32Array,
  sampleRate = TARGET_SAMPLE_RATE,
  maxChunkSeconds = MAX_CHUNK_SECONDS,
  minChunkSeconds = MIN_CHUNK_SECONDS,
  searchSeconds = SILENCE_SEARCH_SECONDS,
): ChunkPlan[] {
  if (samples.length === 0) return [];
  if (!Number.isInteger(sampleRate) || sampleRate <= 0) {
    throw new Error(`Invalid sample rate: ${sampleRate}`);
  }

  const maxSamples = Math.round(maxChunkSeconds * sampleRate);
  const minSamples = Math.round(minChunkSeconds * sampleRate);
  const searchSamples = Math.round(searchSeconds * sampleRate);
  const plans: ChunkPlan[] = [];

  let startSample = 0;
  let index = 0;

  while (startSample < samples.length) {
    const remaining = samples.length - startSample;

    if (remaining <= maxSamples) {
      plans.push(makePlan(index, startSample, samples.length, sampleRate));
      break;
    }

    const windowEnd = startSample + maxSamples;
    const searchStart = Math.max(startSample + minSamples, windowEnd - searchSamples);
    const searchEnd = windowEnd;
    let cutSample = findQuietCutSample(samples, searchStart, searchEnd, sampleRate);

    // Safety guards: ensure forward progress and honor min chunk size.
    if (cutSample <= startSample) {
      cutSample = windowEnd;
    }
    if (cutSample - startSample < minSamples) {
      cutSample = windowEnd;
    }
    if (cutSample > samples.length) {
      cutSample = samples.length;
    }

    plans.push(makePlan(index, startSample, cutSample, sampleRate));
    index += 1;
    startSample = cutSample;

    if (plans.length > 10_000) {
      throw new Error("Chunk planning exceeded safety limit");
    }
  }

  return plans;
}

export function splitSamplesByPlans(samples: Float32Array, plans: ChunkPlan[]): Float32Array[] {
  return plans.map((plan) => samples.slice(plan.startSample, plan.endSample));
}

function makePlan(
  index: number,
  startSample: number,
  endSample: number,
  sampleRate: number,
): ChunkPlan {
  const safeEnd = Math.max(endSample, startSample);
  const durationSec = (safeEnd - startSample) / sampleRate;
  return {
    index,
    startSample,
    endSample: safeEnd,
    startSec: startSample / sampleRate,
    durationSec,
  };
}
