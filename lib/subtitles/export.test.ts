import { describe, expect, it } from "vitest";
import {
  cuesToSrt,
  formatTimestamp,
  toDownloadBaseName,
  transcriptFromCues,
} from "./export";
import type { Cue } from "./types";

const cues: Cue[] = [
  { id: "cue-1", start: 1.23, end: 2.5, text: "నమస్తే\nfriends" },
  { id: "cue-2", start: 62.005, end: 64, text: "How are you?" },
];

describe("formatTimestamp", () => {
  it("formats SRT timestamps", () => {
    expect(formatTimestamp(1.23, ",")).toBe("00:00:01,230");
    expect(formatTimestamp(62.005, ".")).toBe("00:01:02.005");
  });
});

describe("cuesToSrt", () => {
  it("generates numbered SRT with UTF-8 Indic text and two lines", () => {
    const srt = cuesToSrt(cues);
    expect(srt).toContain("1\n00:00:01,230 --> 00:00:02,500\nనమస్తే\nfriends");
    expect(srt).toContain("2\n00:01:02,005 --> 00:01:04,000\nHow are you?");
  });
});

describe("transcriptFromCues", () => {
  it("joins cue lines into a single transcript", () => {
    expect(transcriptFromCues(cues)).toBe("నమస్తే friends How are you?");
  });
});

describe("toDownloadBaseName", () => {
  it("uses the source name and removes unsafe characters", () => {
    expect(toDownloadBaseName("Telugu: reel/01.mp4")).toBe("Telugu-reel-01");
    expect(toDownloadBaseName("")).toBe("subtitles");
  });
});
