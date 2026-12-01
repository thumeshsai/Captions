import { describe, expect, it } from "vitest";
import { buildCues } from "./cues";
import { interpolateNullTimings } from "../sarvam/normalize";
import type { TranscriptItem } from "@/lib/sarvam/types";

function word(text: string, start: number, end: number | null = start + 0.2): TranscriptItem {
  return { text, start, end };
}

describe("buildCues (word level)", () => {
  it("breaks on punctuation", () => {
    const cues = buildCues(
      [word("Hello,", 0, 0.2), word("world", 0.25, 0.5), word("again", 0.55, 0.8)],
      "word",
    );
    expect(cues[0].text).toBe("Hello,");
    expect(cues[1].text).toContain("world");
  });

  it("limits chunks to max 3 words", () => {
    const cues = buildCues(
      [
        word("one", 0, 0.1),
        word("two", 0.15, 0.25),
        word("three", 0.3, 0.4),
        word("four", 0.45, 0.55),
      ],
      "word",
    );
    expect(cues[0].text).toBe("one two three");
    expect(cues[1].text).toBe("four");
  });

  it("breaks when adding a word exceeds max chars", () => {
    const cues = buildCues(
      [
        word("abcdefghijkl", 0, 0.2),
        word("mnopqrstuvwx", 0.25, 0.45),
      ],
      "word",
      { maxCharsPerLine: 20 },
    );
    expect(cues).toHaveLength(2);
    expect(cues[0].text).toBe("abcdefghijkl");
  });

  it("closes gaps under 0.10s to avoid flicker", () => {
    const cues = buildCues(
      [word("one", 0, 0.5), word("two", 0.56, 0.9)],
      "word",
      { wordsPerLine: 1 },
    );
    expect(cues[0].end).toBeCloseTo(cues[1].start, 3);
  });

  it("enforces minimum duration without overlapping next chunk", () => {
    const cues = buildCues(
      [word("one", 0, 0.05), word("two", 0.2, 0.5)],
      "word",
      { wordsPerLine: 1, minCueDurationSec: 0.3, gapCloseSec: 0 },
    );
    expect(cues[0].end - cues[0].start).toBeGreaterThanOrEqual(0.19);
    expect(cues[0].end).toBeLessThanOrEqual(cues[1].start);
  });
});

describe("null timestamp interpolation", () => {
  it("fills null start/end from neighboring timed words", () => {
    const items: TranscriptItem[] = [
      { text: "a", start: 0, end: 1 },
      { text: "b", start: null, end: null },
      { text: "c", start: null, end: null },
      { text: "d", start: 2, end: 3 },
    ];
    const out = interpolateNullTimings(items);
    expect(out[1].start).toBeCloseTo(1, 3);
    expect(out[2].end).toBeCloseTo(2, 3);
    for (const item of out) {
      expect(item.start).not.toBeNull();
      expect(item.end).not.toBeNull();
      expect((item.end as number)).toBeGreaterThan(item.start as number);
    }
  });
});
