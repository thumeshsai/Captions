import { describe, expect, it } from "vitest";
import { MAX_CHUNK_SECONDS, MIN_CHUNK_SECONDS, TARGET_SAMPLE_RATE } from "./constants";
import { findQuietCutSample, frameRms, planChunksForSamples } from "./chunking";

function makeTone(seconds: number, amplitude = 0.2, sampleRate = TARGET_SAMPLE_RATE): Float32Array {
  const length = Math.floor(seconds * sampleRate);
  const out = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    out[i] = Math.sin((2 * Math.PI * 220 * i) / sampleRate) * amplitude;
  }
  return out;
}

function setSilence(
  samples: Float32Array,
  startSec: number,
  durationSec: number,
  sampleRate = TARGET_SAMPLE_RATE,
): void {
  const start = Math.max(0, Math.floor(startSec * sampleRate));
  const end = Math.min(samples.length, Math.floor((startSec + durationSec) * sampleRate));
  for (let i = start; i < end; i += 1) samples[i] = 0;
}

describe("frameRms", () => {
  it("returns 0 for silence and >0 for signal", () => {
    expect(frameRms(new Float32Array(800), 0, 800)).toBe(0);
    expect(frameRms(makeTone(0.05, 0.3), 0, 800)).toBeGreaterThan(0.1);
  });
});

describe("findQuietCutSample", () => {
  it("picks the quietest frame in the search window", () => {
    const samples = makeTone(28, 0.25);
    setSilence(samples, 26.5, 0.2); // quiet frame in the 25-28s search window

    const cut = findQuietCutSample(samples, 25 * TARGET_SAMPLE_RATE, 28 * TARGET_SAMPLE_RATE);
    const cutSec = cut / TARGET_SAMPLE_RATE;

    expect(cutSec).toBeGreaterThanOrEqual(25);
    expect(cutSec).toBeLessThanOrEqual(27.95);
    // Should land inside the inserted silence window (26.5-26.7s). Equal-RMS frames
    // prefer later cuts, so the last fully-silent 50ms frame is acceptable.
    expect(cutSec).toBeGreaterThanOrEqual(26.5);
    expect(cutSec).toBeLessThanOrEqual(26.7);
  });
});

describe("planChunksForSamples", () => {
  it("returns one chunk for audio <= 28s", () => {
    const samples = makeTone(12);
    const plans = planChunksForSamples(samples);

    expect(plans).toHaveLength(1);
    expect(plans[0].startSec).toBe(0);
    expect(plans[0].durationSec).toBeCloseTo(12, 5);
  });

  it("cuts in the quiet search window for long audio", () => {
    const samples = makeTone(60, 0.2);
    setSilence(samples, 26.2, 0.15); // first chunk should cut here
    setSilence(samples, 54.1, 0.15); // second chunk (starts at ~26.2) should find a quiet spot

    const plans = planChunksForSamples(samples);

    expect(plans.length).toBeGreaterThan(1);
    expect(plans[0].durationSec).toBeGreaterThanOrEqual(MIN_CHUNK_SECONDS);
    expect(plans[0].durationSec).toBeLessThanOrEqual(MAX_CHUNK_SECONDS);
    expect(plans[0].durationSec).toBeGreaterThanOrEqual(25);
    expect(plans[0].durationSec).toBeLessThanOrEqual(27.5);

    // Chunks should be contiguous and cover the full buffer.
    expect(plans[0].startSample).toBe(0);
    for (let i = 1; i < plans.length; i += 1) {
      expect(plans[i].startSample).toBe(plans[i - 1].endSample);
      expect(plans[i].durationSec).toBeGreaterThan(0);
      expect(plans[i].durationSec).toBeLessThanOrEqual(MAX_CHUNK_SECONDS);
    }
    expect(plans[plans.length - 1].endSample).toBe(samples.length);
  });

  it("never creates chunks shorter than the minimum unless it is the final remainder", () => {
    const samples = makeTone(35, 0.2); // should become ~26-28s + remainder
    const plans = planChunksForSamples(samples);

    expect(plans.length).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < plans.length - 1; i += 1) {
      expect(plans[i].durationSec).toBeGreaterThanOrEqual(MIN_CHUNK_SECONDS);
    }
    expect(plans[plans.length - 1].durationSec).toBeGreaterThan(0);
  });

  it("returns empty for empty input", () => {
    expect(planChunksForSamples(new Float32Array(0))).toEqual([]);
  });
});
