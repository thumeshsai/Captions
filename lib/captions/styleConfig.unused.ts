import { CAPTION_STYLE_PRESETS, type CaptionStylePreset } from "@/lib/timeline/types";

/**
 * Sample-editor caption style config (single source of truth).
 * Start with 10 Trending styles; add the rest only after approval.
 */
export const TRENDING_STYLE_IDS = [
  "punch-box",
  "mint-grow",
  "fat-drop",
  "sport-slant",
  "color-cycle",
  "hollow-fill",
  "one-word",
  "ring-focus",
  "underline-bar",
  "pill-pop",
] as const;

export type TrendingStyleId = (typeof TRENDING_STYLE_IDS)[number];

export const SAMPLE_EDITOR_TRENDING_STYLES: CaptionStylePreset[] = TRENDING_STYLE_IDS
  .map((id) => CAPTION_STYLE_PRESETS.find((p) => p.id === id))
  .filter((p): p is CaptionStylePreset => Boolean(p));

export const SAMPLE_EDITOR_DEFAULT_STYLE_ID: TrendingStyleId = "punch-box";

// Remaining presets available for later (do not expose in UI until approved).
export const SAMPLE_EDITOR_REMAINING_STYLES: CaptionStylePreset[] = CAPTION_STYLE_PRESETS.filter(
  (p) => !TRENDING_STYLE_IDS.includes(p.id as TrendingStyleId),
);
