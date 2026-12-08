import { describe, expect, it } from "vitest";
import { downsamplePeaks } from "./waveform";

describe("downsamplePeaks", () => {
  it("returns empty for empty input", () => {
    expect(downsamplePeaks([], 100)).toEqual([]);
    expect(downsamplePeaks([1, 2], 0)).toEqual([]);
  });

  it("returns one peak per block using absolute max", () => {
    const peaks = downsamplePeaks([0.1, -0.5, 0.2, 0.9, -0.3, 0.1], 3);
    expect(peaks).toHaveLength(3);
    expect(peaks[0]).toBeCloseTo(0.5);
    expect(peaks[1]).toBeCloseTo(0.9);
    expect(peaks[2]).toBeCloseTo(0.3);
  });

  it("does not exceed requested target count", () => {
    const peaks = downsamplePeaks(new Float32Array(16000).fill(0.2), 1000);
    expect(peaks.length).toBe(1000);
  });

  it("handles short inputs", () => {
    expect(downsamplePeaks([0.2, -0.4], 10)).toEqual([0.2, 0.4]);
  });
});
