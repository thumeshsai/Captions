import { describe, expect, it } from "vitest";
import { normalizeSarvamResponse } from "./normalize";

describe("normalizeSarvamResponse", () => {
  it("normalizes word timestamps and offsets by chunk start", () => {
    const result = normalizeSarvamResponse(
      {
        transcript: "hello world",
        words: [
          { text: "hello", start: 0.1, end: 0.5 },
          { text: "world", start: 0.6, end: 1.0 },
        ],
      },
      "transcribe",
      12,
    );

    expect(result.granularity).toBe("word");
    expect(result.items).toEqual([
      { text: "hello", start: 12.1, end: 12.5 },
      { text: "world", start: 12.6, end: 13 },
    ]);
  });

  it("normalizes segment timestamps for translate mode", () => {
    const result = normalizeSarvamResponse(
      {
        transcript: "Hello there",
        segments: [{ text: "Hello there", start: 0, end: 2.5 }],
      },
      "translate",
      30,
    );

    expect(result.granularity).toBe("segment");
    expect(result.items).toEqual([{ text: "Hello there", start: 30, end: 32.5 }]);
  });

  it("interpolates null word timestamps defensively", () => {
    const result = normalizeSarvamResponse(
      {
        words: [
          { text: "hi", start: null, end: null },
          { text: "there", start: 1, end: 1.2 },
        ],
      },
      "codemix",
      5,
    );

    expect(result.items[0].start).not.toBeNull();
    expect(result.items[0].end).not.toBeNull();
    expect((result.items[0].end as number)).toBeGreaterThan(result.items[0].start as number);
    expect(result.items[1]).toEqual({ text: "there", start: 6, end: 6.2 });
  });

  it("falls back to legacy timestamps shape", () => {
    const result = normalizeSarvamResponse(
      {
        timestamps: {
          words: ["hello world"],
          start_time_seconds: [0],
          end_time_seconds: [1.5],
        },
      },
      "transcribe",
      2,
    );

    expect(result.items).toEqual([{ text: "hello world", start: 2, end: 3.5 }]);
  });

  it("falls back to transcript text when timestamps are missing", () => {
    const result = normalizeSarvamResponse({ transcript: "  hello  " }, "translate", 10);
    expect(result.items).toEqual([{ text: "hello", start: 10, end: null }]);
  });
});
