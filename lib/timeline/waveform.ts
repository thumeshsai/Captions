/**
 * Downsample mono PCM samples into absolute peak values for waveform rendering.
 * Pure function: no DOM, no audio decoding.
 */
export function downsamplePeaks(samples: ArrayLike<number>, targetCount: number): number[] {
  if (targetCount <= 0 || samples.length === 0) return [];

  const count = Math.min(targetCount, samples.length);
  const blockSize = samples.length / count;
  const peaks: number[] = new Array(count);

  for (let i = 0; i < count; i++) {
    const start = Math.floor(i * blockSize);
    const end = Math.min(samples.length, Math.floor((i + 1) * blockSize));
    let peak = 0;
    for (let j = start; j < end; j++) {
      const value = Math.abs(samples[j] ?? 0);
      if (value > peak) peak = value;
    }
    peaks[i] = peak;
  }

  return peaks;
}
