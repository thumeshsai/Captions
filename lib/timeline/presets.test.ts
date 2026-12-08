import { describe, expect, it } from "vitest";
import {
  CAPTION_STYLE_PRESETS,
  LEGACY_CAPTION_STYLE_ID_MAP,
  normalizeCaptionStyleId,
} from "./types";

describe("caption style presets", () => {
  it("exposes a grouped preset list", () => {
    expect(CAPTION_STYLE_PRESETS.length).toBe(12);
    const groups = new Set(CAPTION_STYLE_PRESETS.map((p) => p.group));
    expect(groups).toEqual(new Set(["Clean", "Pop"]));
  });

  it("gives every preset a label and description", () => {
    for (const preset of CAPTION_STYLE_PRESETS) {
      expect(preset.label.length).toBeGreaterThan(0);
      expect(preset.description.length).toBeGreaterThan(0);
    }
  });

  it("migrates legacy preset ids to supported presets", () => {
    expect(normalizeCaptionStyleId("hormozi")).toBe("foil-editorial");
    expect(normalizeCaptionStyleId("mrbeast")).toBe("obsidian-frame");
    expect(normalizeCaptionStyleId("simple")).toBe("pure-white");
    expect(normalizeCaptionStyleId("clean")).toBe("pure-white");
    expect(normalizeCaptionStyleId("typewriter")).toBe("mono-type");
    expect(normalizeCaptionStyleId("neon")).toBe("neon-pop");
    expect(normalizeCaptionStyleId("clean-yellow")).toBe("pure-white");
    expect(normalizeCaptionStyleId("clean-classic")).toBe("pure-white");
    expect(normalizeCaptionStyleId("clean-minimal")).toBe("pure-white");
  });

  it("keeps every legacy mapping target valid", () => {
    const ids = new Set(CAPTION_STYLE_PRESETS.map((p) => p.id));
    for (const target of Object.values(LEGACY_CAPTION_STYLE_ID_MAP)) {
      expect(ids.has(target)).toBe(true);
    }
  });

  it("falls back safely for unknown values", () => {
    expect(normalizeCaptionStyleId("not-a-real-style")).toBe("pure-white");
    expect(normalizeCaptionStyleId(null)).toBe("pure-white");
  });
});

