import { describe, expect, it } from "vitest";
import type { Cue } from "@/lib/subtitles/types";
import {
  findActiveCue,
  mergeCueWithNext,
  moveCue,
  nudgeCue,
  splitCue,
  validateTimes,
} from "./edit";

function cues(): Cue[] {
  return [
    { id: "cue-1", start: 0, end: 2, text: "మొదటి లైన్" },
    { id: "cue-2", start: 2.1, end: 4, text: "రెండవ లైన్" },
    { id: "cue-3", start: 4.1, end: 6, text: "మూడవ లైన్" },
  ];
}

describe("timeline editing", () => {
  it("nudges cues and clamps to zero", () => {
    expect(nudgeCue(cues(), "cue-2", 0.1)[1]).toMatchObject({ start: 2.2, end: 4.1 });
    expect(nudgeCue(cues(), "cue-1", -5)[0]).toMatchObject({ start: 0, end: 0 });
  });

  it("splits a multi-line cue in half", () => {
    const source: Cue[] = [
      { id: "cue-1", start: 1, end: 3, text: "ఒకటి\nరెండు" },
    ];
    const result = splitCue(source, "cue-1");
    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({ end: 2, text: "ఒకటి" });
    expect(result[1]).toMatchObject({ start: 2, end: 3, text: "రెండు" });
  });

  it("does not split a very short cue", () => {
    expect(splitCue([{ id: "cue-1", start: 1, end: 1.2, text: "చిన్నది" }], "cue-1")).toHaveLength(1);
  });

  it("merges a cue with the next one", () => {
    const result = mergeCueWithNext(cues(), "cue-1");
    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({ end: 4, text: "మొదటి లైన్\nరెండవ లైన్" });
  });

  it("moves cues without dropping them", () => {
    const result = moveCue(cues(), "cue-1", 1);
    expect(result.map((cue) => cue.id)).toEqual(["cue-2", "cue-1", "cue-3"]);
  });

  it("finds the active cue at a given time", () => {
    expect(findActiveCue(cues(), 2.2)?.id).toBe("cue-2");
    expect(findActiveCue(cues(), 2)).toBeNull();
  });

  it("prefers word timings over a shortened cue boundary", () => {
    const source: Cue[] = [
      {
        id: "a",
        start: 0,
        end: 0.85,
        text: "one",
        words: [{ text: "one", start: 0.8, end: 0.95 }],
      },
    ];
    expect(findActiveCue(source, 0.9)?.id).toBe("a");
  });

  it("flags overlaps and invalid times", () => {
    const result = validateTimes([
      { id: "a", start: 0, end: 3, text: "a" },
      { id: "b", start: 2, end: 4, text: "b" },
      { id: "c", start: 5, end: 4, text: "c" },
    ]);
    expect(result.a.overlap).toBe(true);
    expect(result.b.overlap).toBe(true);
    expect(result.c.startValid).toBe(false);
  });
});
