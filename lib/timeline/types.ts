export type CaptionPosition = "bottom" | "middle" | "top";

export type CaptionFont = "noto" | "inter" | "jakarta" | "montserrat" | "poppins" | "bebas" | "mono" | "lucida";

export type CaptionStyleMode =
  | "standard"
  | "karaoke"
  | "hormozi"
  | "mrbeast"
  | "neon"
  | "boxed"
  | "outline"
  | "underline"
  | "pill"
  | "glow"
  | "gradient"
  | "glass";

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
  | "elastic"
  | "neon-glow"
  | "glitch"
  | "blur-in"
  | "scale-in"
  | "highlight-box"
  | "static"
  | "text-3d";

export type CaptionStylePreset = {
  id: string;
  label: string;
  description: string;
  group: "Clean" | "Pop";
  mode: CaptionStyleMode;
  highlightColor: string;
  textColor?: string;
  activeTextColor?: string;
  captionBg?: string;
  strokeColor?: string;
  uppercase?: boolean;
  weight?: number;
  font?: CaptionFont;
  position?: CaptionPosition;
  fontSize?: number;
  animation?: CaptionAnimation;
};

export const CAPTION_ANIMATION_OPTIONS: { value: CaptionAnimation; label: string }[] = [
  { value: "none", label: "None" },
  { value: "pop-in", label: "Pop In" },
  { value: "bounce", label: "Bounce" },
  { value: "karaoke-sweep", label: "Karaoke Sweep" },
  { value: "word-highlight", label: "Word Highlight" },
  { value: "typewriter", label: "Typewriter" },
  { value: "slide-up", label: "Slide Up" },
  { value: "slide-down", label: "Slide Down" },
  { value: "fade", label: "Fade" },
  { value: "elastic", label: "Elastic" },
  { value: "neon-glow", label: "Neon Glow" },
  { value: "glitch", label: "Glitch" },
  { value: "blur-in", label: "Blur In" },
  { value: "scale-in", label: "Scale In" },
  { value: "highlight-box", label: "Highlight Box" },
  { value: "static", label: "Static" },
  { value: "text-3d", label: "3D Text" },
];

export const CAPTION_STYLE_PRESETS: CaptionStylePreset[] = [
  { id: "clean-dark", label: "Dark", description: "Readable captions on a dark bar.", group: "Clean", mode: "boxed", highlightColor: "#FFFFFF", textColor: "#FFFFFF", activeTextColor: "#FFFFFF", captionBg: "rgba(0,0,0,0.82)", font: "jakarta", position: "bottom", fontSize: 22, animation: "slide-up" },
  { id: "clean-outline", label: "Outline", description: "Bold outline for busy backgrounds.", group: "Clean", mode: "outline", highlightColor: "#FFFFFF", textColor: "#FFFFFF", strokeColor: "#000000", font: "montserrat", position: "bottom", fontSize: 24, weight: 800, animation: "fade" },
  { id: "mono-type", label: "Mono Type", description: "Typewriter-style captions with a clean mono look.", group: "Clean", mode: "standard", highlightColor: "#F4C45A", textColor: "#FFFFFF", font: "mono", position: "bottom", fontSize: 22, weight: 700, animation: "typewriter" },
  { id: "pure-white", label: "Pure White", description: "Pure white text with a clean, simple look.", group: "Clean", mode: "standard", highlightColor: "#FFFFFF", textColor: "#FFFFFF", captionBg: "transparent", font: "inter", position: "bottom", fontSize: 24, weight: 700, animation: "none" },
  { id: "pure-lucida", label: "Pure Lucida", description: "Clean Lucida-style captions in pure white.", group: "Clean", mode: "standard", highlightColor: "#FFFFFF", textColor: "#FFFFFF", captionBg: "transparent", font: "lucida", position: "bottom", fontSize: 24, weight: 600, animation: "none" },
  { id: "glass", label: "Glass", description: "Frosted glass caption pill with soft blur.", group: "Clean", mode: "glass", highlightColor: "#F4C45A", textColor: "#FFFFFF", captionBg: "rgba(20, 18, 16, 0.35)", font: "inter", position: "bottom", fontSize: 24, weight: 700, animation: "none" },

  { id: "foil-editorial", label: "Foil Editorial", description: "Bold editorial look with a bright accent.", group: "Pop", mode: "hormozi", highlightColor: "#F9D84A", textColor: "#FFFFFF", strokeColor: "#111111", font: "montserrat", position: "middle", fontSize: 30, uppercase: true, weight: 900, animation: "pop-in" },
  { id: "obsidian-frame", label: "Obsidian Frame", description: "High-contrast box style for punchy lines.", group: "Pop", mode: "boxed", highlightColor: "#E8D48A", textColor: "#F7F3E8", activeTextColor: "#E8D48A", captionBg: "rgba(12, 12, 12, 0.92)", strokeColor: "#E8D48A", font: "bebas", position: "middle", fontSize: 30, uppercase: true, weight: 800, animation: "pop-in" },
  { id: "karaoke-gold", label: "Karaoke Gold", description: "Word-by-word highlight with golden energy.", group: "Pop", mode: "karaoke", highlightColor: "#F4C45A", textColor: "#FFFFFF", activeTextColor: "#111111", font: "montserrat", position: "bottom", fontSize: 26, weight: 800, animation: "karaoke-sweep" },
  { id: "champagne-ribbon", label: "Champagne Ribbon", description: "Soft glow highlight with a premium finish.", group: "Pop", mode: "underline", highlightColor: "#F2D38A", textColor: "#FFF8E7", activeTextColor: "#F7E7B0", captionBg: "rgba(20, 18, 16, 0.45)", font: "poppins", position: "bottom", fontSize: 24, weight: 700, animation: "fade" },
  { id: "neon-pop", label: "Neon Pop", description: "Electric glow for high-energy clips.", group: "Pop", mode: "neon", highlightColor: "#7CFF6B", textColor: "#DFFFE0", font: "montserrat", position: "middle", fontSize: 28, weight: 800, animation: "neon-glow" },
  { id: "gradient-pop", label: "Gradient Pop", description: "Colorful gradient text with bounce.", group: "Pop", mode: "gradient", highlightColor: "#FFD166", textColor: "#FFFFFF", font: "poppins", position: "middle", fontSize: 28, weight: 800, animation: "bounce" },
];

export const CAPTION_STYLE_PRESET_IDS = CAPTION_STYLE_PRESETS.map((preset) => preset.id) as [string, ...string[]];

export const LEGACY_CAPTION_STYLE_ID_MAP: Record<string, string> = {
  classic: "pure-white",
  outline: "clean-outline",
  underline: "champagne-ribbon",
  boxed: "clean-dark",
  "bold-punch": "foil-editorial",
  "pop-box": "obsidian-frame",
  "highlight-box": "karaoke-gold",
  "clean-yellow": "pure-white",
  "clean-classic": "pure-white",
  "clean-minimal": "pure-white",
  glow: "champagne-ribbon",
  hormozi: "foil-editorial",
  mrbeast: "obsidian-frame",
  simple: "pure-white",
  clean: "pure-white",
  word: "pure-white",
  pill: "karaoke-gold",
  pop: "obsidian-frame",
  mono: "mono-type",
  neon: "neon-pop",
  cyber: "neon-pop",
  bubble: "karaoke-gold",
  gradient: "gradient-pop",
  typewriter: "mono-type",
};

export function normalizeCaptionStyleId(value: unknown): string {
  if (typeof value !== "string") return "pure-white";
  const mapped = LEGACY_CAPTION_STYLE_ID_MAP[value] ?? value;
  return CAPTION_STYLE_PRESETS.some((preset) => preset.id === mapped) ? mapped : "pure-white";
}

export type CaptionStyleId = string;

export type CaptionSettings = {
  fontSize: number;
  position: CaptionPosition;
  font: CaptionFont;
  highlightColor: string;
  wordHighlight: boolean;
  captionStyle: CaptionStyleId;
  animation: CaptionAnimation;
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
};

export const DEFAULT_CAPTION_SETTINGS: CaptionSettings = {
  fontSize: 24,
  position: "bottom",
  font: "inter",
  highlightColor: "#F4C45A",
  wordHighlight: true,
  captionStyle: "pure-white",
  animation: "pop-in",
};

export function getCaptionStylePreset(id: string): CaptionStylePreset {
  const normalized = normalizeCaptionStyleId(id);
  return CAPTION_STYLE_PRESETS.find((preset) => preset.id === normalized) ?? CAPTION_STYLE_PRESETS[0];
}
