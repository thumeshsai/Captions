import { describe, expect, it } from "vitest";
import {
  CAPTION_STYLE_PRESETS,
  normalizeCaptionStyleId,
} from "./types";

const PUNCHLINE_IDS = [
  "punch-box",
  "mint-grow",
  "fat-drop",
  "sport-slant",
  "color-cycle",
  "hollow-fill",
  "one-word",
  "ring-focus",
  "bracket-focus",
  "wave-line",
  "underline-bar",
  "pill-pop",
  "soft-focus",
  "aurora-word",
  "serif-story",
  "hero-line",
  "hero-stack",
  "glow-word",
  "line-chips",
  "terminal-type",
  "cinema-line",
] as const;

describe("caption style presets", () => {
  it("exposes the Punchline presets in order", () => {
    const punchline = CAPTION_STYLE_PRESETS.filter((p) => p.group === "Punchline");
    expect(punchline.map((p) => p.id)).toEqual(PUNCHLINE_IDS);
    // Tight Grotesk and Festive Gold are Clean presets. Telugu Serif and Telugu Native are Telugu presets.
    expect(CAPTION_STYLE_PRESETS.map((p) => p.id)).toEqual([...PUNCHLINE_IDS, "tight-grotesk", "telugu-serif", "telugu-native-ntr", "festive-gold"]);
  });

  it("gives every preset required defaults", () => {
    for (const preset of CAPTION_STYLE_PRESETS) {
      expect(preset.label.length).toBeGreaterThan(0);
      expect(preset.description.length).toBeGreaterThan(0);
      expect(preset.position).toBeTruthy();
      expect(preset.font).toBeTruthy();
      expect(preset.fontSize).toBeGreaterThan(0);
      expect(preset.animation).toBeTruthy();
      expect([1, 2, 3]).toContain(preset.wordsPerLine);
    }
  });

  it("sets one-word to 1 word per line and keeps hero/serif/line-chips/punch-box multi-word", () => {
    const byId = new Map(CAPTION_STYLE_PRESETS.map((p) => [p.id, p]));
    expect(byId.get("one-word")?.wordsPerLine).toBe(1);
    expect(byId.get("punch-box")?.wordsPerLine).toBe(3);
    expect(byId.get("line-chips")?.wordsPerLine).toBe(3);
    expect(byId.get("hero-line")?.wordsPerLine).toBe(3);
    expect(byId.get("serif-story")?.wordsPerLine).toBe(3);
  });

  it("maps unknown and old saved ids to punch-box", () => {
    expect(normalizeCaptionStyleId("hormozi")).toBe("punch-box");
    expect(normalizeCaptionStyleId("pure-white")).toBe("punch-box");
    expect(normalizeCaptionStyleId("not-a-real-style")).toBe("punch-box");
    expect(normalizeCaptionStyleId(null)).toBe("punch-box");
    expect(normalizeCaptionStyleId(undefined)).toBe("punch-box");
  });
});
