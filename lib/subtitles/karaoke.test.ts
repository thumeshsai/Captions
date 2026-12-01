import { describe, expect, it } from "vitest";
import {
  alignCueWords,
  applyCuePatch,
  cueWithAlignedWords,
  distributeWordTimings,
  findActiveWordIndex,
  hasActiveWord,
  wordsForTextRange,
} from "./karaoke";
import type { Cue } from "./types";

describe("karaoke word alignment", () => {
  it("distributes cue time across words without overlaps", () => {
    const words = distributeWordTimings("ఒక చిన్న వాక్యం", 1, 5);
    expect(words).toHaveLength(3);
    expect(words[0].start).toBe(1);
    expect(words[2].end).toBe(5);
    for (let i = 1; i < words.length; i += 1) {
      expect(words[i].start).toBeGreaterThanOrEqual(words[i - 1].end);
    }
  });

  it("preserves supplied word timings even when cue bounds are normalized", () => {
    const cue: Cue = {
      id: "a",
      start: 1,
      end: 4,
      text: "Hello world",
      words: [
        { text: "Hello", start: 0.5, end: 2 },
        { text: "world", start: 2.1, end: 4.5 },
      ],
    };
    const aligned = alignCueWords(cue);
    expect(aligned[0].start).toBe(0.5);
    expect(aligned[1].end).toBe(4.5);
  });

  it("shifts word timings only when the cue start is edited", () => {
    const cue: Cue = {
      id: "a",
      start: 0,
      end: 2,
      text: "one two",
      words: [
        { text: "one", start: 0.1, end: 0.8 },
        { text: "two", start: 0.9, end: 1.8 },
      ],
    };
    const moved = applyCuePatch(cue, { start: 5, end: 7 });
    expect(moved.words?.[0].start).toBe(5.1);
    expect(moved.words?.[1].end).toBe(6.8);

    const textOnly = applyCuePatch(cue, { text: "one two!" });
    expect(textOnly.words?.[0].start).toBe(0.1);
  });

  it("detects an active word independently of cue bounds", () => {
    const cue: Cue = {
      id: "a",
      start: 0,
      end: 0.85,
      text: "one",
      words: [{ text: "one", start: 0.8, end: 0.95 }],
    };
    expect(hasActiveWord(cue, 0.9)).toBe(true);
    expect(hasActiveWord(cue, 0.7)).toBe(false);
  });

  it("redistributes timings after the caption text is edited", () => {
    const cue: Cue = {
      id: "a",
      start: 0,
      end: 3,
      text: "one two three",
      words: [
        { text: "one", start: 0, end: 1 },
        { text: "two", start: 1, end: 2 },
      ],
    };
    const next = cueWithAlignedWords({ ...cue, text: "one two three four" });
    expect(next.words).toHaveLength(4);
    expect(next.words?.[3].end).toBe(3);
  });

  it("keeps timing order when a cue is nudged", () => {
    const cue: Cue = {
      id: "a",
      start: 0,
      end: 2,
      text: "మొదటి రెండు",
      words: [
        { text: "మొదటి", start: 0, end: 0.9 },
        { text: "రెండు", start: 1, end: 2 },
      ],
    };
    const moved = cueWithAlignedWords({
      ...cue,
      start: 5,
      end: 7,
      words: cue.words?.map((word) => ({ ...word, start: word.start + 5, end: word.end + 5 })),
    });
    expect(moved.words?.[0].start).toBe(5);
    expect(moved.words?.[1].end).toBe(7);
  });

  it("finds the active word and returns null in gaps", () => {
    const words = distributeWordTimings("one two three", 0, 3);
    expect(findActiveWordIndex(words, 0.1)).toBe(0);
    expect(findActiveWordIndex(words, 0.9)).toBe(1);
    expect(findActiveWordIndex(words, 3)).toBeNull();
    expect(findActiveWordIndex(words, Number.NaN)).toBeNull();
  });

  it("splits word timings into a cue sub-range", () => {
    const cue: Cue = {
      id: "a",
      start: 0,
      end: 4,
      text: "one two three four",
      words: distributeWordTimings("one two three four", 0, 4),
    };
    const first = wordsForTextRange(cue, "one two", 0, 2);
    const second = wordsForTextRange(cue, "three four", 2, 4);
    expect(first.map((word) => word.text)).toEqual(["one", "two"]);
    expect(second[0].start).toBeGreaterThanOrEqual(2);
    expect(second[1].end).toBe(4);
  });
});
