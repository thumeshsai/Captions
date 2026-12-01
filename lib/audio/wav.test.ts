import { describe, expect, it } from "vitest";
import { TARGET_SAMPLE_RATE } from "./constants";
import { createWavBlob, encodeWavPcm16, wavByteSize } from "./wav";

function readAscii(buffer: ArrayBuffer, start: number, length: number): string {
  return String.fromCharCode(...new Uint8Array(buffer, start, length));
}

describe("encodeWavPcm16", () => {
  it("writes a valid 16-bit mono WAV header", () => {
    const samples = new Float32Array([0, 0.5, -0.5, 1, -1]);
    const buffer = encodeWavPcm16(samples, TARGET_SAMPLE_RATE);
    const view = new DataView(buffer);

    expect(readAscii(buffer, 0, 4)).toBe("RIFF");
    expect(readAscii(buffer, 8, 4)).toBe("WAVE");
    expect(readAscii(buffer, 12, 4)).toBe("fmt ");
    expect(readAscii(buffer, 36, 4)).toBe("data");
    expect(view.getUint32(4, true)).toBe(36 + samples.length * 2);
    expect(view.getUint16(20, true)).toBe(1);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(TARGET_SAMPLE_RATE);
    expect(view.getUint32(28, true)).toBe(TARGET_SAMPLE_RATE * 2);
    expect(view.getUint16(32, true)).toBe(2);
    expect(view.getUint16(34, true)).toBe(16);
    expect(view.getUint32(40, true)).toBe(samples.length * 2);
    expect(buffer.byteLength).toBe(wavByteSize(samples.length));
  });

  it("clamps samples and encodes 16-bit PCM values", () => {
    const samples = new Float32Array([0, 1, -1, 2, -2]);
    const view = new DataView(encodeWavPcm16(samples, 16_000));

    expect(view.getInt16(44, true)).toBe(0);
    expect(view.getInt16(46, true)).toBe(32767);
    expect(view.getInt16(48, true)).toBe(-32768);
    expect(view.getInt16(50, true)).toBe(32767);
    expect(view.getInt16(52, true)).toBe(-32768);
  });

  it("creates an audio/wav Blob", () => {
    const blob = createWavBlob(new Float32Array(1600), 16_000);
    expect(blob.type).toBe("audio/wav");
    expect(blob.size).toBe(wavByteSize(1600));
  });

  it("keeps a 28s 16kHz mono chunk under 1MB", () => {
    const samples = new Float32Array(28 * 16_000);
    const buffer = encodeWavPcm16(samples, 16_000);
    expect(buffer.byteLength).toBe(44 + 28 * 16_000 * 2);
    expect(buffer.byteLength).toBeLessThan(1_000_000);
  });
});
