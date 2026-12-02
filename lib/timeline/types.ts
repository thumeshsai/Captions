export type CaptionPosition = "bottom" | "middle" | "top";

export type CaptionFont = "noto" | "inter" | "jakarta" | "mono";
export type CaptionStyle = "standard" | "karaoke" | "hormozi";

export type CaptionSettings = {
  fontSize: number;
  position: CaptionPosition;
  font: CaptionFont;
  /** Hex color used behind the active karaoke word. */
  highlightColor: string;
  /** Highlight the currently spoken word inside the active chunk. */
  wordHighlight: boolean;
  /** Visual caption style preset. */
  captionStyle: CaptionStyle;
};

export const CAPTION_POSITION_OPTIONS: { value: CaptionPosition; label: string }[] = [
  { value: "bottom", label: "Bottom" },
  { value: "middle", label: "Middle" },
  { value: "top", label: "Top" },
];

export const CAPTION_FONT_OPTIONS: { value: CaptionFont; label: string }[] = [
  { value: "noto", label: "Noto Sans Telugu" },
  { value: "inter", label: "Inter" },
  { value: "jakarta", label: "Plus Jakarta Sans" },
  { value: "mono", label: "JetBrains Mono" },
];

/**
 * Indic scripts always fall back to Noto Sans so a Latin typeface change
 * never breaks Telugu/Devanagari/Tamil/Kannada/Malayalam glyphs.
 */
export const CAPTION_FONT_STACK: Record<CaptionFont, string> = {
  noto: "var(--font-caption)",
  inter: "var(--font-inter), var(--font-noto-telugu), sans-serif",
  jakarta: "var(--font-plus-jakarta), var(--font-noto-telugu), sans-serif",
  mono: "var(--font-jetbrains), var(--font-noto-telugu), monospace",
};

export const DEFAULT_CAPTION_SETTINGS: CaptionSettings = {
  fontSize: 22,
  position: "bottom",
  font: "noto",
  highlightColor: "#FFFFFF",
  wordHighlight: true,
  captionStyle: "standard",
};

export const CAPTION_FONT_MIN = 14;
export const CAPTION_FONT_MAX = 48;
