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

  it("limits chunks to max 3 words and balances the split (no one-word orphan)", () => {
    const cues = buildCues(
      [
        word("one", 0, 0.1),
        word("two", 0.15, 0.25),
        word("three", 0.3, 0.4),
        word("four", 0.45, 0.55),
      ],
      "word",
    );
    expect(cues[0].text).toBe("one two");
    expect(cues[1].text).toBe("three four");
  });

  it("keeps a slow speaker's words together and breaks only at their real pauses", () => {
    // ~0.35s gap between every word, ~1.1s pause between phrases.
    const slow: TranscriptItem[] = [];
    let t = 0.5;
    for (const phrase of ["the first thing", "you need", "to see"]) {
      for (const w of phrase.split(" ")) {
        slow.push(word(w, t, t + 0.3));
        t += 0.65;
      }
      t += 0.75;
    }
    const cues = buildCues(slow, "word");
    expect(cues.map((cue) => cue.text)).toEqual(["the first thing", "you need", "to see"]);
    // Without adaptation the fixed 0.15s threshold would make one cue per word.
    const fixed = buildCues(slow, "word", { adaptivePause: false });
    expect(fixed).toHaveLength(7);
  });

  it("keeps the fixed pause threshold for fast speech", () => {
    const fast: TranscriptItem[] = [];
    let t = 0;
    for (const w of ["a", "b", "c", "d", "e", "f"]) {
      fast.push(word(w, t, t + 0.2));
      t += 0.22;
    }
    fast.push(word("g", t + 0.5, t + 0.7));
    const cues = buildCues(fast, "word");
    expect(cues[cues.length - 1].text).toBe("g");
    expect(cues[cues.length - 1].start).toBeCloseTo(t + 0.5, 3);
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

  it("keeps word-level cue end aligned to word timestamp when gap is small", () => {
    const cues = buildCues(
      [word("one", 0, 0.5), word("two", 0.56, 0.9)],
      "word",
      { wordsPerLine: 1 },
    );
    expect(cues[0].end).toBeCloseTo(0.5, 3);
    expect(cues[1].start).toBeCloseTo(0.56, 3);
  });

  it("does not extend word cue past word end when enforcing minimum duration", () => {
    const cues = buildCues(
      [word("one", 0, 0.05), word("two", 0.2, 0.5)],
      "word",
      { wordsPerLine: 1, minCueDurationSec: 0.3, gapCloseSec: 0 },
    );
    expect(cues[0].end).toBeCloseTo(0.05, 3);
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