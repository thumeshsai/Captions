import type { WordsPerLine } from "@/lib/subtitles/types";

export type CaptionPosition = "bottom" | "middle" | "top";

export type CaptionBox = {
  /** Center X of the text block as a fraction (0..1) of the video frame. */
  cx: number;
  /** Center Y of the text block as a fraction (0..1) of the video frame. */
  cy: number;
  /** Multiplier on the preset font size (1 = default). */
  scale: number;
};

export const DEFAULT_CAPTION_BOX: CaptionBox = { cx: 0.5, cy: 0.78, scale: 1 };
export const CAPTION_BOX_SCALE_MIN = 0.4;
export const CAPTION_BOX_SCALE_MAX = 3;

export function clampCaptionBox(box: Partial<CaptionBox> | null | undefined): CaptionBox {
  const scale = Math.min(CAPTION_BOX_SCALE_MAX, Math.max(CAPTION_BOX_SCALE_MIN, Number(box?.scale ?? DEFAULT_CAPTION_BOX.scale)));
  const cx = Math.min(0.98, Math.max(0.02, Number(box?.cx ?? DEFAULT_CAPTION_BOX.cx)));
  const cy = Math.min(0.98, Math.max(0.02, Number(box?.cy ?? DEFAULT_CAPTION_BOX.cy)));
  return {
    cx: Number.isFinite(cx) ? cx : DEFAULT_CAPTION_BOX.cx,
    cy: Number.isFinite(cy) ? cy : DEFAULT_CAPTION_BOX.cy,
    scale: Number.isFinite(scale) ? scale : DEFAULT_CAPTION_BOX.scale,
  };
}

export function migrateCaptionBox(input: { box?: Partial<CaptionBox> | null; position?: unknown; fontSize?: unknown; baseFontSize?: number }): CaptionBox {
  if (input.box && typeof input.box === "object") {
    const b = input.box as Partial<CaptionBox>;
    if (typeof b.cx === "number" || typeof b.cy === "number" || typeof b.scale === "number") return clampCaptionBox(b);
  }
  const position = input.position === "top" ? "top" : input.position === "middle" ? "middle" : "bottom";
  const cy = position === "top" ? 0.15 : position === "middle" ? 0.5 : 0.78;
  const base = typeof input.baseFontSize === "number" && input.baseFontSize > 0 ? input.baseFontSize : 28;
  const old = typeof input.fontSize === "number" && Number.isFinite(input.fontSize) ? input.fontSize : base;
  const scale = Math.min(CAPTION_BOX_SCALE_MAX, Math.max(CAPTION_BOX_SCALE_MIN, old / base));
  return clampCaptionBox({ cx: 0.5, cy, scale });
}

export type CaptionFont = "noto" | "inter" | "jakarta" | "montserrat" | "poppins" | "bebas" | "mono" | "lucida" | "spaceGrotesk" | "notoSerifTelugu" | "ntr";

export type CaptionStyleId =
  | "punch-box"
  | "mint-grow"
  | "fat-drop"
  | "sport-slant"
  | "color-cycle"
  | "hollow-fill"
  | "one-word"
  | "ring-focus"
  | "bracket-focus"
  | "wave-line"
  | "underline-bar"
  | "pill-pop"
  | "soft-focus"
  | "aurora-word"
  | "serif-story"
  | "hero-line"
  | "hero-stack"
  | "glow-word"
  | "line-chips"
  | "terminal-type"
  | "cinema-line"
  | "tight-grotesk"
  | "telugu-serif"
  | "telugu-native-ntr"
  | "festive-gold";

export type CaptionAnimation =
  | "none"
  | "pop-in"
  | "bounce"
  | "karaoke-sweep"
  | "word-highlight"
  | "typewriter"
  | "slide-up"
  | "slide-down"
  | "fade"
  | "fade-out"
  | "elastic"
  | "neon-glow"
  | "glitch"
  | "blur-in"
  | "scale-in"
  | "highlight-box"
  | "static"
  | "text-3d";

export type CaptionStylePreset = {
  id: CaptionStyleId;
  label: string;
  description: string;
  group: "Punchline" | "Clean" | "Telugu";
  highlightColor: string;
  textColor: string;
  activeTextColor?: string;
  captionBg?: string;
  strokeColor?: string;
  uppercase?: boolean;
  weight?: number;
  font: CaptionFont;
  position: CaptionPosition;
  fontSize: number;
  animation: CaptionAnimation;
  wordsPerLine: WordsPerLine;
};

export const CAPTION_ANIMATION_OPTIONS: { value: CaptionAnimation; label: string }[] = [
  { value: "none", label: "None" },
  { value: "fade", label: "Fade In" },
  { value: "fade-out", label: "Fade Out" },
  { value: "pop-in", label: "Pop Up" },
  { value: "bounce", label: "Bounce" },
  { value: "slide-up", label: "Slide Up" },
  { value: "slide-down", label: "Slide Down" },
  { value: "scale-in", label: "Scale" },
  { value: "blur-in", label: "Blur In" },
  { value: "elastic", label: "Elastic" },
  { value: "typewriter", label: "Word-by-Word Reveal" },
  { value: "word-highlight", label: "Highlight Transition" },
  { value: "neon-glow", label: "Neon Glow" },
  { value: "glitch", label: "Glitch" },
  { value: "text-3d", label: "3D Text" },
];

export const CAPTION_STYLE_PRESETS: CaptionStylePreset[] = [
  { id: "punch-box", label: "Punch Box", description: "White words with a coral box that snaps to the active word.", group: "Punchline", highlightColor: "#F04E37", textColor: "#FFFFFF", activeTextColor: "#FFFFFF", captionBg: "transparent", font: "montserrat", position: "bottom", fontSize: 28, weight: 800, uppercase: true, animation: "none", wordsPerLine: 3 },
  { id: "mint-grow", label: "Mint Grow", description: "White words; the active word turns mint and grows.", group: "Punchline", highlightColor: "#34D399", textColor: "#FFFFFF", strokeColor: "#111111", font: "montserrat", position: "bottom", fontSize: 28, weight: 800, uppercase: true, animation: "none", wordsPerLine: 3 },
  { id: "fat-drop", label: "Fat Drop", description: "Chunky words with an orange-yellow active pop and bounce.", group: "Punchline", highlightColor: "#FACC15", textColor: "#FFFFFF", strokeColor: "#18181B", font: "poppins", position: "bottom", fontSize: 30, weight: 800, uppercase: false, animation: "bounce", wordsPerLine: 3 },
  { id: "sport-slant", label: "Sport Slant", description: "Forward-slanted white words turning golden on the active word.", group: "Punchline", highlightColor: "#FACC15", textColor: "#FFFFFF", strokeColor: "#111111", font: "montserrat", position: "bottom", fontSize: 28, weight: 900, uppercase: true, animation: "none", wordsPerLine: 3 },
  { id: "color-cycle", label: "Color Cycle", description: "Each active word cycles through green, coral, and yellow.", group: "Punchline", highlightColor: "#10B981", textColor: "#FFFFFF", strokeColor: "#111111", font: "poppins", position: "bottom", fontSize: 28, weight: 800, uppercase: true, animation: "none", wordsPerLine: 3 },
  { id: "hollow-fill", label: "Hollow Fill", description: "Outlined words that fill hot pink when active.", group: "Punchline", highlightColor: "#EC4899", textColor: "#FFFFFF", activeTextColor: "#EC4899", strokeColor: "#FFFFFF", font: "montserrat", position: "bottom", fontSize: 30, weight: 800, uppercase: true, animation: "none", wordsPerLine: 3 },
  { id: "one-word", label: "One Word", description: "One big word at a time with a quick punch-in.", group: "Punchline", highlightColor: "#FFFFFF", textColor: "#FFFFFF", activeTextColor: "#FFFFFF", font: "montserrat", position: "middle", fontSize: 36, weight: 900, uppercase: true, animation: "pop-in", wordsPerLine: 1 },
  { id: "ring-focus", label: "Ring Focus", description: "A mint hand-drawn ring circles the active word.", group: "Punchline", highlightColor: "#34D399", textColor: "#FFFFFF", activeTextColor: "#FFFFFF", font: "poppins", position: "bottom", fontSize: 28, weight: 700, uppercase: false, animation: "none", wordsPerLine: 3 },
  { id: "bracket-focus", label: "Bracket Focus", description: "Cyan corner brackets snap around the active word.", group: "Punchline", highlightColor: "#38BDF8", textColor: "#9CA3AF", activeTextColor: "#FFFFFF", font: "montserrat", position: "bottom", fontSize: 28, weight: 800, uppercase: true, animation: "none", wordsPerLine: 3 },
  { id: "wave-line", label: "Wave Line", description: "A yellow squiggly underline glides under the active word.", group: "Punchline", highlightColor: "#FACC15", textColor: "#FFFFFF", activeTextColor: "#FFFFFF", font: "poppins", position: "bottom", fontSize: 28, weight: 700, uppercase: false, animation: "none", wordsPerLine: 3 },
  { id: "underline-bar", label: "Underline Bar", description: "A coral bar slides under the active word.", group: "Punchline", highlightColor: "#F04E37", textColor: "#FFFFFF", activeTextColor: "#FFFFFF", font: "poppins", position: "bottom", fontSize: 28, weight: 700, uppercase: false, animation: "none", wordsPerLine: 3 },
  { id: "pill-pop", label: "Pill Pop", description: "The active word pops inside a white pill.", group: "Punchline", highlightColor: "#FFFFFF", textColor: "#FFFFFF", activeTextColor: "#111827", captionBg: "#FFFFFF", font: "poppins", position: "bottom", fontSize: 28, weight: 700, uppercase: false, animation: "pop-in", wordsPerLine: 3 },
  { id: "soft-focus", label: "Soft Focus", description: "Words fade from blur to sharp in sequence.", group: "Punchline", highlightColor: "#FFFFFF", textColor: "rgba(255,255,255,0.85)", activeTextColor: "#FFFFFF", font: "inter", position: "bottom", fontSize: 26, weight: 500, uppercase: false, animation: "blur-in", wordsPerLine: 3 },
  { id: "aurora-word", label: "Aurora Word", description: "The active word fills with a purple-pink-amber gradient.", group: "Punchline", highlightColor: "#EC4899", textColor: "#FFFFFF", activeTextColor: "#FFFFFF", font: "montserrat", position: "bottom", fontSize: 30, weight: 900, uppercase: true, animation: "none", wordsPerLine: 3 },
  { id: "serif-story", label: "Serif Story", description: "Clean white words with a serif emphasis that rises in.", group: "Punchline", highlightColor: "#FFFFFF", textColor: "#FFFFFF", activeTextColor: "#FFFFFF", font: "inter", position: "bottom", fontSize: 26, weight: 500, uppercase: false, animation: "fade", wordsPerLine: 3 },
  { id: "hero-line", label: "Hero Line", description: "Small context on top, big golden hero line below.", group: "Punchline", highlightColor: "#FACC15", textColor: "#FFFFFF", activeTextColor: "#FACC15", font: "montserrat", position: "middle", fontSize: 28, weight: 800, uppercase: false, animation: "pop-in", wordsPerLine: 3 },
  { id: "hero-stack", label: "Hero Stack", description: "Small context on top, big hero line in the middle, small context below.", group: "Punchline", highlightColor: "#FACC15", textColor: "#FFFFFF", activeTextColor: "#FACC15", font: "montserrat", position: "middle", fontSize: 28, weight: 800, uppercase: false, animation: "pop-in", wordsPerLine: 3 },
  { id: "glow-word", label: "Glow Word", description: "White words with a soft pulsing glow on the active word.", group: "Punchline", highlightColor: "#FFFFFF", textColor: "#FFFFFF", activeTextColor: "#FFFFFF", font: "montserrat", position: "bottom", fontSize: 28, weight: 800, uppercase: true, animation: "none", wordsPerLine: 3 },
  { id: "line-chips", label: "Line Chips", description: "Each line pops as a white chip; the last line hits in coral.", group: "Punchline", highlightColor: "#F04E37", textColor: "#111827", activeTextColor: "#F04E37", captionBg: "#FFFFFF", font: "poppins", position: "bottom", fontSize: 26, weight: 700, uppercase: false, animation: "pop-in", wordsPerLine: 3 },
  { id: "terminal-type", label: "Terminal Type", description: "Monospace terminal with a mint prompt and typing cursor.", group: "Punchline", highlightColor: "#34D399", textColor: "#FFFFFF", activeTextColor: "#FFFFFF", captionBg: "rgba(24,24,27,0.85)", font: "mono", position: "bottom", fontSize: 24, weight: 500, uppercase: false, animation: "typewriter", wordsPerLine: 3 },
  { id: "cinema-line", label: "Cinema Line", description: "Thin white cinematic line with a gentle fade.", group: "Punchline", highlightColor: "#FFFFFF", textColor: "#FFFFFF", activeTextColor: "#FFFFFF", font: "inter", position: "bottom", fontSize: 22, weight: 400, uppercase: false, animation: "fade", wordsPerLine: 3 },
  { id: "tight-grotesk", label: "Tight Grotesk", description: "Tight, bold grotesk caption.", group: "Clean", highlightColor: "#FFFFFF", textColor: "#FFFFFF", activeTextColor: "#FFFFFF", font: "spaceGrotesk", position: "bottom", fontSize: 54, weight: 600, uppercase: false, animation: "none", wordsPerLine: 3 },
  { id: "telugu-serif", label: "Telugu Serif", description: "Native-script Telugu caption style using Noto Serif Telugu.", group: "Telugu", highlightColor: "#FFD166", textColor: "#FFFFFF", activeTextColor: "#FFD166", font: "notoSerifTelugu", position: "bottom", fontSize: 56, weight: 600, uppercase: false, animation: "pop-in", wordsPerLine: 3 },
  { id: "telugu-native-ntr", label: "Telugu Native", description: "Native-script Telugu caption style using NTR.", group: "Telugu", highlightColor: "#FFD166", textColor: "#FFFFFF", activeTextColor: "#FFD166", font: "ntr", position: "bottom", fontSize: 56, weight: 400, uppercase: false, animation: "pop-in", wordsPerLine: 3 },
  { id: "festive-gold", label: "Festive Gold", description: "Text-only gold gradient caption with soft matte sheen.", group: "Clean", highlightColor: "#D91E26", textColor: "#C4A478", activeTextColor: "#D91E26", captionBg: "transparent", font: "montserrat", position: "bottom", fontSize: 28, weight: 600, uppercase: false, animation: "pop-in", wordsPerLine: 3 },];

export const CAPTION_STYLE_PRESET_IDS = CAPTION_STYLE_PRESETS.map((preset) => preset.id) as [CaptionStyleId, ...CaptionStyleId[]];

const PUNCHLINE_IDS = new Set<string>(CAPTION_STYLE_PRESET_IDS);

export function normalizeCaptionStyleId(value: unknown): CaptionStyleId {
  if (typeof value === "string" && PUNCHLINE_IDS.has(value)) return value as CaptionStyleId;
  // Any unknown or old saved id maps to punch-box so existing localStorage sessions do not break.
  return "punch-box";
}

export type CaptionBackgroundStyle =
  | { type: "none" }
  | { type: "solid"; color: string }
  | { type: "gradient"; colors: [string, string]; angleDeg?: number }
  | { type: "image"; assetId: string; opacity?: number };

export type CaptionSettings = {
  /** Base font size (preset/default). Kept for migration/compat. */
  fontSize: number;
  /** Legacy position. Kept for migration/compat. */
  position: CaptionPosition;
  /** Caption box (center + scale) in video-frame fractions. */
  box: CaptionBox;
  font: CaptionFont;
  highlightColor: string;
  wordHighlight: boolean;
  captionStyle: CaptionStyleId;
  animation: CaptionAnimation;
  /** Optional custom styling (preview + export). */
  customFontFamily?: string;
  textColor?: string;
  outlineColor?: string;
  outlineWidth?: number;
  shadowBlur?: number;
  shadowColor?: string;
  shadowOffsetY?: number;
  background?: CaptionBackgroundStyle;
};

export const CAPTION_STYLE_OPTIONS = CAPTION_STYLE_PRESETS.map((preset) => ({
  value: preset.id,
  label: preset.label,
  group: preset.group,
}));

export const CAPTION_FONT_MIN = 18;
export const CAPTION_FONT_MAX = 38;

export const CAPTION_POSITION_OPTIONS: { value: CaptionPosition; label: string }[] = [
  { value: "bottom", label: "Bottom" },
  { value: "middle", label: "Middle" },
  { value: "top", label: "Top" },
];

export const CAPTION_FONT_OPTIONS: { value: CaptionFont; label: string }[] = [
  { value: "noto", label: "Noto Sans" },
  { value: "inter", label: "Inter" },
  { value: "jakarta", label: "Plus Jakarta" },
  { value: "montserrat", label: "Montserrat" },
  { value: "poppins", label: "Poppins" },
  { value: "bebas", label: "Bebas Neue" },
  { value: "mono", label: "JetBrains Mono" },
  { value: "lucida", label: "Lucida Sans" },
  { value: "spaceGrotesk", label: "Space Grotesk" },
  { value: "notoSerifTelugu", label: "Noto Serif Telugu" },
  { value: "ntr", label: "NTR Telugu" },
];

export const CAPTION_FONT_STACK: Record<CaptionFont, string> = {
  noto: 'var(--font-noto-telugu), var(--font-anek-telugu), var(--font-noto-devanagari), var(--font-noto-tamil), var(--font-noto-kannada), var(--font-noto-malayalam), sans-serif',
  inter: 'var(--font-inter), var(--font-hind-guntur), var(--font-noto-telugu), var(--font-noto-devanagari), sans-serif',
  jakarta: 'var(--font-plus-jakarta), var(--font-hind-guntur), var(--font-noto-telugu), var(--font-noto-devanagari), sans-serif',
  montserrat: 'var(--font-montserrat), var(--font-anek-telugu), var(--font-noto-telugu), var(--font-noto-devanagari), sans-serif',
  poppins: 'var(--font-poppins), var(--font-mandali), var(--font-noto-telugu), var(--font-noto-devanagari), sans-serif',
  bebas: 'var(--font-bebas), var(--font-ramabhadra), var(--font-noto-telugu), var(--font-noto-devanagari), sans-serif',
  mono: 'var(--font-jetbrains), var(--font-noto-telugu), monospace',
  lucida: '"Lucida Sans", "Lucida Grande", "Lucida Sans Unicode", var(--font-hind-guntur), var(--font-noto-telugu), sans-serif',
  spaceGrotesk: 'var(--font-space-grotesk), var(--font-hind-guntur), var(--font-noto-telugu), var(--font-noto-devanagari), var(--font-noto-tamil), var(--font-noto-kannada), var(--font-noto-malayalam), system-ui, sans-serif',
  notoSerifTelugu: 'var(--font-noto-serif-telugu), var(--font-noto-telugu), var(--font-hind-guntur), serif',
  ntr: 'var(--font-ntr), var(--font-noto-telugu), var(--font-hind-guntur), sans-serif',
};

export const DEFAULT_CAPTION_SETTINGS: CaptionSettings = {
  fontSize: 28,
  position: "bottom",
  box: { ...DEFAULT_CAPTION_BOX },
  font: "montserrat",
  highlightColor: "#F04E37",
  wordHighlight: true,
  captionStyle: "punch-box",
  animation: "none",
};

export function getCaptionStylePreset(id: string): CaptionStylePreset {
  const normalized = normalizeCaptionStyleId(id);
  return CAPTION_STYLE_PRESETS.find((preset) => preset.id === normalized) ?? CAPTION_STYLE_PRESETS[0];
}
