export type CaptionPosition = "bottom" | "middle" | "top";

export type CaptionFont = "noto" | "inter" | "jakarta" | "montserrat" | "poppins" | "bebas" | "mono";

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
  | "gradient";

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
  group: string;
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
  { value: "fade", label: "Fade In / Out" },
  { value: "elastic", label: "Elastic" },
  { value: "neon-glow", label: "Neon Glow" },
  { value: "glitch", label: "Glitch" },
  { value: "blur-in", label: "Blur In" },
  { value: "scale-in", label: "Scale In" },
  { value: "highlight-box", label: "Highlight Box" },
  { value: "static", label: "Static" },
  { value: "text-3d", label: "3D Text" },
];

const P = (p: CaptionStylePreset): CaptionStylePreset => p;

export const CAPTION_STYLE_PRESETS: CaptionStylePreset[] = [
  // 1. Creator & Viral
  P({ id: "hormozi-bold", label: "Hormozi Bold", group: "Creator & Viral", mode: "hormozi", highlightColor: "#FFD500", uppercase: true, weight: 800, font: "montserrat", position: "middle", fontSize: 36, animation: "pop-in" }),
  P({ id: "mrbeast-pop", label: "MrBeast Pop", group: "Creator & Viral", mode: "mrbeast", highlightColor: "#00FF4C", uppercase: true, weight: 900, font: "montserrat", position: "middle", fontSize: 34, animation: "pop-in" }),
  P({ id: "word-punch", label: "Word Punch", group: "Creator & Viral", mode: "hormozi", highlightColor: "#FF3B30", uppercase: true, weight: 900, font: "bebas", position: "middle", fontSize: 38, animation: "bounce" }),
  P({ id: "yellow-highlight", label: "Yellow Highlight", group: "Creator & Viral", mode: "pill", highlightColor: "#FACC15", font: "montserrat", weight: 700, animation: "word-highlight" }),
  P({ id: "big-word-stack", label: "Big Word Stack", group: "Creator & Viral", mode: "hormozi", highlightColor: "#FFFFFF", uppercase: true, weight: 900, font: "bebas", position: "middle", fontSize: 42, animation: "scale-in" }),
  P({ id: "bouncing-captions", label: "Bouncing Captions", group: "Creator & Viral", mode: "mrbeast", highlightColor: "#22D3EE", uppercase: true, weight: 800, font: "poppins", position: "middle", fontSize: 34, animation: "bounce" }),
  P({ id: "viral-pop", label: "Viral Pop", group: "Creator & Viral", mode: "hormozi", highlightColor: "#A3E635", uppercase: true, weight: 800, font: "montserrat", position: "middle", fontSize: 36, animation: "pop-in" }),
  P({ id: "dynamic-bold", label: "Dynamic Bold", group: "Creator & Viral", mode: "hormozi", highlightColor: "#60A5FA", uppercase: true, weight: 800, font: "montserrat", position: "middle", fontSize: 36, animation: "elastic" }),
  P({ id: "punchline", label: "Punchline", group: "Creator & Viral", mode: "mrbeast", highlightColor: "#FB7185", uppercase: true, weight: 900, font: "bebas", position: "middle", fontSize: 38, animation: "pop-in" }),
  P({ id: "beast-mode", label: "Beast Mode", group: "Creator & Viral", mode: "mrbeast", highlightColor: "#F97316", uppercase: true, weight: 900, font: "montserrat", position: "middle", fontSize: 36, animation: "bounce" }),

  // 2. Technology & AI
  P({ id: "future-tech", label: "Future Tech", group: "Technology & AI", mode: "neon", highlightColor: "#67E8F9", font: "jakarta", animation: "neon-glow" }),
  P({ id: "cyber-neon", label: "Cyber Neon", group: "Technology & AI", mode: "neon", highlightColor: "#22D3EE", font: "mono", animation: "neon-glow" }),
  P({ id: "developer-clean", label: "Developer Clean", group: "Technology & AI", mode: "standard", highlightColor: "#93C5FD", font: "mono", animation: "none" }),
  P({ id: "terminal-style", label: "Terminal Style", group: "Technology & AI", mode: "boxed", highlightColor: "#4ADE80", captionBg: "rgba(0,0,0,0.85)", textColor: "#86EFAC", activeTextColor: "#4ADE80", font: "mono", animation: "typewriter" }),
  P({ id: "ai-gradient", label: "AI Gradient", group: "Technology & AI", mode: "gradient", highlightColor: "#C084FC", textColor: "#60A5FA", font: "jakarta", animation: "fade" }),
  P({ id: "code-highlight", label: "Code Highlight", group: "Technology & AI", mode: "pill", highlightColor: "#38BDF8", font: "mono", animation: "word-highlight" }),
  P({ id: "matrix-green", label: "Matrix Green", group: "Technology & AI", mode: "glow", highlightColor: "#22C55E", textColor: "#86EFAC", font: "mono", animation: "typewriter" }),
  P({ id: "digital-pulse", label: "Digital Pulse", group: "Technology & AI", mode: "neon", highlightColor: "#A78BFA", font: "jakarta", animation: "pop-in" }),

  // 3. News & Journalism
  P({ id: "breaking-news", label: "Breaking News", group: "News & Journalism", mode: "boxed", highlightColor: "#FFFFFF", captionBg: "rgba(220,38,38,0.9)", uppercase: true, weight: 800, font: "montserrat", animation: "slide-up" }),
  P({ id: "news-broadcast", label: "News Broadcast", group: "News & Journalism", mode: "boxed", highlightColor: "#FACC15", captionBg: "rgba(15,23,42,0.85)", font: "inter", weight: 700, animation: "fade" }),
  P({ id: "news-explainer", label: "News Explainer", group: "News & Journalism", mode: "boxed", highlightColor: "#38BDF8", captionBg: "rgba(0,0,0,0.72)", font: "inter", animation: "word-highlight" }),
  P({ id: "editorial-headlines", label: "Editorial Headlines", group: "News & Journalism", mode: "outline", highlightColor: "#FFFFFF", strokeColor: "#000000", uppercase: true, weight: 800, font: "montserrat", animation: "slide-up" }),
  P({ id: "news-ticker", label: "News Ticker", group: "News & Journalism", mode: "boxed", highlightColor: "#FDE047", captionBg: "rgba(17,24,39,0.92)", font: "inter", weight: 700, animation: "slide-up" }),
  P({ id: "reporter-classic", label: "Reporter Classic", group: "News & Journalism", mode: "standard", highlightColor: "#FFFFFF", font: "inter", weight: 600, animation: "none" }),
  P({ id: "urgent-alert", label: "Urgent Alert", group: "News & Journalism", mode: "boxed", highlightColor: "#111827", captionBg: "rgba(250,204,21,0.95)", textColor: "#111827", activeTextColor: "#000", uppercase: true, weight: 800, font: "montserrat", animation: "pop-in" }),
  P({ id: "documentary-news", label: "Documentary News", group: "News & Journalism", mode: "boxed", highlightColor: "#E5E7EB", captionBg: "rgba(0,0,0,0.65)", font: "jakarta", animation: "fade" }),

  // 4. Podcast & Interview
  P({ id: "podcast-classic", label: "Podcast Classic", group: "Podcast & Interview", mode: "boxed", highlightColor: "#FFFFFF", captionBg: "rgba(0,0,0,0.55)", font: "inter", animation: "fade" }),
  P({ id: "podcast-glow", label: "Podcast Glow", group: "Podcast & Interview", mode: "glow", highlightColor: "#A78BFA", font: "poppins", animation: "neon-glow" }),
  P({ id: "dual-speaker", label: "Dual Speaker", group: "Podcast & Interview", mode: "pill", highlightColor: "#60A5FA", font: "inter", animation: "word-highlight" }),
  P({ id: "minimal-interview", label: "Minimal Interview", group: "Podcast & Interview", mode: "standard", highlightColor: "#FFFFFF", font: "inter", animation: "none" }),
  P({ id: "studio-bold", label: "Studio Bold", group: "Podcast & Interview", mode: "outline", highlightColor: "#FFFFFF", strokeColor: "#000000", font: "montserrat", weight: 700, animation: "scale-in" }),
  P({ id: "conversation-highlight", label: "Conversation Highlight", group: "Podcast & Interview", mode: "karaoke", highlightColor: "#FACC15", font: "poppins", animation: "karaoke-sweep" }),
  P({ id: "speaker-focus", label: "Speaker Focus", group: "Podcast & Interview", mode: "boxed", highlightColor: "#22D3EE", captionBg: "rgba(17,24,39,0.78)", font: "jakarta", animation: "word-highlight" }),
  P({ id: "deep-talk", label: "Deep Talk", group: "Podcast & Interview", mode: "standard", highlightColor: "#CBD5E1", font: "jakarta", animation: "fade" }),

  // 5. Professional & Corporate
  P({ id: "corporate-clean", label: "Corporate Clean", group: "Professional & Corporate", mode: "standard", highlightColor: "#FFFFFF", font: "inter", animation: "none" }),
  P({ id: "business-premium", label: "Business Premium", group: "Professional & Corporate", mode: "boxed", highlightColor: "#E5E7EB", captionBg: "rgba(15,23,42,0.75)", font: "jakarta", animation: "fade" }),
  P({ id: "apple-minimal", label: "Apple Minimal", group: "Professional & Corporate", mode: "standard", highlightColor: "#FFFFFF", font: "inter", weight: 500, animation: "fade" }),
  P({ id: "finance-gold", label: "Finance Gold", group: "Professional & Corporate", mode: "outline", highlightColor: "#F59E0B", strokeColor: "rgba(0,0,0,0.85)", font: "montserrat", weight: 700, animation: "scale-in" }),
  P({ id: "executive", label: "Executive", group: "Professional & Corporate", mode: "boxed", highlightColor: "#CBD5E1", captionBg: "rgba(30,41,59,0.82)", font: "jakarta", animation: "fade" }),
  P({ id: "linkedin-professional", label: "LinkedIn Professional", group: "Professional & Corporate", mode: "pill", highlightColor: "#60A5FA", font: "inter", animation: "word-highlight" }),
  P({ id: "modern-office", label: "Modern Office", group: "Professional & Corporate", mode: "standard", highlightColor: "#93C5FD", font: "poppins", animation: "none" }),
  P({ id: "formal-subtitle", label: "Formal Subtitle", group: "Professional & Corporate", mode: "boxed", highlightColor: "#FFFFFF", captionBg: "rgba(0,0,0,0.7)", font: "inter", animation: "none" }),

  // 6. Education & Tutorials
  P({ id: "karaoke-pro", label: "Karaoke Pro", group: "Education & Tutorials", mode: "karaoke", highlightColor: "#FFFFFF", font: "poppins", animation: "karaoke-sweep" }),
  P({ id: "teacher-highlight", label: "Teacher Highlight", group: "Education & Tutorials", mode: "pill", highlightColor: "#FDE047", font: "poppins", animation: "word-highlight" }),
  P({ id: "study-notes", label: "Study Notes", group: "Education & Tutorials", mode: "boxed", highlightColor: "#1D4ED8", captionBg: "rgba(255,255,255,0.92)", textColor: "#1F2937", activeTextColor: "#1D4ED8", font: "inter", animation: "fade" }),
  P({ id: "typewriter-edu", label: "Typewriter", group: "Education & Tutorials", mode: "standard", highlightColor: "#E5E7EB", font: "mono", animation: "typewriter" }),
  P({ id: "smart-learning", label: "Smart Learning", group: "Education & Tutorials", mode: "underline", highlightColor: "#38BDF8", font: "poppins", animation: "word-highlight" }),
  P({ id: "step-by-step", label: "Step-by-Step", group: "Education & Tutorials", mode: "boxed", highlightColor: "#4ADE80", captionBg: "rgba(17,24,39,0.8)", font: "inter", animation: "slide-up" }),
  P({ id: "keyword-focus", label: "Keyword Focus", group: "Education & Tutorials", mode: "karaoke", highlightColor: "#FACC15", font: "montserrat", weight: 700, animation: "word-highlight" }),
  P({ id: "classroom", label: "Classroom", group: "Education & Tutorials", mode: "boxed", highlightColor: "#FBBF24", captionBg: "rgba(30,41,59,0.78)", font: "poppins", animation: "fade" }),

  // 7. Gaming & Entertainment
  P({ id: "gaming-rgb", label: "Gaming RGB", group: "Gaming & Entertainment", mode: "gradient", highlightColor: "#F472B6", textColor: "#22D3EE", font: "montserrat", weight: 800, animation: "neon-glow" }),
  P({ id: "comic-pop", label: "Comic Pop", group: "Gaming & Entertainment", mode: "mrbeast", highlightColor: "#FDE047", uppercase: true, weight: 900, font: "poppins", position: "middle", fontSize: 34, animation: "bounce" }),
  P({ id: "meme-captions", label: "Meme Captions", group: "Gaming & Entertainment", mode: "hormozi", highlightColor: "#FFFFFF", uppercase: true, weight: 900, font: "bebas", position: "middle", fontSize: 40, animation: "pop-in" }),
  P({ id: "glitch-effect", label: "Glitch Effect", group: "Gaming & Entertainment", mode: "neon", highlightColor: "#F43F5E", font: "mono", uppercase: true, animation: "glitch" }),
  P({ id: "arcade-neon", label: "Arcade Neon", group: "Gaming & Entertainment", mode: "neon", highlightColor: "#A3E635", font: "bebas", uppercase: true, animation: "neon-glow" }),
  P({ id: "retro-pixel", label: "Retro Pixel", group: "Gaming & Entertainment", mode: "boxed", highlightColor: "#4ADE80", captionBg: "rgba(0,0,0,0.85)", textColor: "#86EFAC", font: "mono", uppercase: true, animation: "static" }),
  P({ id: "cartoon-bounce", label: "Cartoon Bounce", group: "Gaming & Entertainment", mode: "outline", highlightColor: "#FDE047", strokeColor: "#111827", font: "poppins", weight: 800, animation: "bounce" }),
  P({ id: "streamer-mode", label: "Streamer Mode", group: "Gaming & Entertainment", mode: "boxed", highlightColor: "#A78BFA", captionBg: "rgba(17,24,39,0.82)", font: "montserrat", weight: 700, animation: "pop-in" }),

  // 8. Cinematic & Storytelling
  P({ id: "cinematic-serif", label: "Cinematic Serif", group: "Cinematic & Storytelling", mode: "standard", highlightColor: "#F5F5F5", font: "jakarta", weight: 500, animation: "fade" }),
  P({ id: "luxury-editorial", label: "Luxury Editorial", group: "Cinematic & Storytelling", mode: "standard", highlightColor: "#E5E7EB", font: "poppins", weight: 500, animation: "fade" }),
  P({ id: "travel-diary", label: "Travel Diary", group: "Cinematic & Storytelling", mode: "boxed", highlightColor: "#FDE68A", captionBg: "rgba(0,0,0,0.45)", font: "poppins", animation: "slide-up" }),
  P({ id: "documentary", label: "Documentary", group: "Cinematic & Storytelling", mode: "boxed", highlightColor: "#FFFFFF", captionBg: "rgba(0,0,0,0.6)", font: "inter", animation: "fade" }),
  P({ id: "soft-minimal", label: "Soft Minimal", group: "Cinematic & Storytelling", mode: "standard", highlightColor: "#E2E8F0", font: "inter", animation: "fade" }),
  P({ id: "storytelling", label: "Storytelling", group: "Cinematic & Storytelling", mode: "standard", highlightColor: "#FCD34D", font: "jakarta", animation: "typewriter" }),
  P({ id: "movie-trailer", label: "Movie Trailer", group: "Cinematic & Storytelling", mode: "outline", highlightColor: "#FFFFFF", strokeColor: "#000000", uppercase: true, weight: 800, font: "bebas", animation: "scale-in" }),
  P({ id: "dramatic-reveal", label: "Dramatic Reveal", group: "Cinematic & Storytelling", mode: "glow", highlightColor: "#F8FAFC", font: "montserrat", weight: 700, animation: "blur-in" }),

  // 9. Lifestyle & Social Media
  P({ id: "daily-vlog", label: "Daily Vlog", group: "Lifestyle & Social Media", mode: "outline", highlightColor: "#FFFFFF", strokeColor: "#000000", font: "poppins", weight: 700, animation: "pop-in" }),
  P({ id: "fashion-editorial", label: "Fashion Editorial", group: "Lifestyle & Social Media", mode: "standard", highlightColor: "#F9A8D4", font: "poppins", weight: 600, animation: "fade" }),
  P({ id: "beauty-glow", label: "Beauty Glow", group: "Lifestyle & Social Media", mode: "glow", highlightColor: "#F9A8D4", font: "poppins", animation: "neon-glow" }),
  P({ id: "food-pop", label: "Food Pop", group: "Lifestyle & Social Media", mode: "mrbeast", highlightColor: "#FDE047", uppercase: true, weight: 800, font: "poppins", position: "middle", fontSize: 34, animation: "bounce" }),
  P({ id: "fitness-punch", label: "Fitness Punch", group: "Lifestyle & Social Media", mode: "hormozi", highlightColor: "#EF4444", uppercase: true, weight: 900, font: "bebas", position: "middle", fontSize: 38, animation: "pop-in" }),
  P({ id: "travel-aesthetic", label: "Travel Aesthetic", group: "Lifestyle & Social Media", mode: "boxed", highlightColor: "#FDE68A", captionBg: "rgba(0,0,0,0.4)", font: "jakarta", animation: "slide-up" }),
  P({ id: "influencer-style", label: "Influencer Style", group: "Lifestyle & Social Media", mode: "pill", highlightColor: "#F472B6", font: "poppins", animation: "word-highlight" }),
  P({ id: "lifestyle-minimal", label: "Lifestyle Minimal", group: "Lifestyle & Social Media", mode: "standard", highlightColor: "#FFFFFF", font: "inter", animation: "fade" }),

  // 10. Music & Special Categories
  P({ id: "music-karaoke", label: "Music Karaoke", group: "Music & Special", mode: "karaoke", highlightColor: "#22D3EE", font: "poppins", weight: 700, animation: "karaoke-sweep" }),
  P({ id: "lyrics-highlight", label: "Lyrics Highlight", group: "Music & Special", mode: "karaoke", highlightColor: "#F472B6", font: "montserrat", weight: 700, animation: "karaoke-sweep" }),
  P({ id: "devotional", label: "Devotional", group: "Music & Special", mode: "boxed", highlightColor: "#FCD34D", captionBg: "rgba(120,53,15,0.45)", font: "jakarta", animation: "fade" }),
  P({ id: "kids-learning", label: "Kids Learning", group: "Music & Special", mode: "pill", highlightColor: "#4ADE80", font: "poppins", weight: 700, animation: "bounce" }),
  P({ id: "wedding-elegance", label: "Wedding Elegance", group: "Music & Special", mode: "standard", highlightColor: "#FDE68A", font: "jakarta", weight: 500, animation: "fade" }),
  P({ id: "motivational", label: "Motivational", group: "Music & Special", mode: "hormozi", highlightColor: "#FACC15", uppercase: true, weight: 800, font: "montserrat", position: "middle", fontSize: 36, animation: "pop-in" }),
  P({ id: "sports-action", label: "Sports Action", group: "Music & Special", mode: "mrbeast", highlightColor: "#EF4444", uppercase: true, weight: 900, font: "bebas", position: "middle", fontSize: 38, animation: "slide-up" }),
  P({ id: "emotional-story", label: "Emotional Story", group: "Music & Special", mode: "glow", highlightColor: "#CBD5E1", font: "jakarta", animation: "blur-in" }),

  // Backward-compatible aliases
  P({ id: "standard", label: "Standard (Legacy)", group: "Legacy", mode: "standard", highlightColor: "#FFFFFF" }),
  P({ id: "hormozi", label: "Hormozi (Legacy)", group: "Legacy", mode: "hormozi", highlightColor: "#FFD500", uppercase: true, weight: 800, font: "montserrat", position: "middle", fontSize: 36, animation: "pop-in" }),
  P({ id: "mrbeast", label: "MrBeast (Legacy)", group: "Legacy", mode: "mrbeast", highlightColor: "#00FF4C", uppercase: true, weight: 900, font: "montserrat", position: "middle", fontSize: 34, animation: "pop-in" }),
  P({ id: "neon", label: "Neon (Legacy)", group: "Legacy", mode: "neon", highlightColor: "#22D3EE", animation: "neon-glow" }),
  P({ id: "boxed", label: "Boxed (Legacy)", group: "Legacy", mode: "boxed", highlightColor: "#FACC15", captionBg: "rgba(0,0,0,0.72)" }),
];

export type CaptionStyle = (typeof CAPTION_STYLE_PRESETS)[number]["id"];

export const CAPTION_STYLE_OPTIONS = CAPTION_STYLE_PRESETS
  .filter((p) => p.group !== "Legacy")
  .map((p) => ({ value: p.id, label: p.label, group: p.group }));

export function getCaptionStylePreset(id: string): CaptionStylePreset {
  return CAPTION_STYLE_PRESETS.find((p) => p.id === id) ?? CAPTION_STYLE_PRESETS[0];
}

export type CaptionSettings = {
  fontSize: number;
  position: CaptionPosition;
  font: CaptionFont;
  highlightColor: string;
  wordHighlight: boolean;
  captionStyle: CaptionStyle;
  animation: CaptionAnimation;
};

export const CAPTION_POSITION_OPTIONS: { value: CaptionPosition; label: string }[] = [
  { value: "bottom", label: "Bottom" },
  { value: "middle", label: "Middle" },
  { value: "top", label: "Top" },
];

export const CAPTION_FONT_OPTIONS: { value: CaptionFont; label: string }[] = [
  { value: "noto", label: "Noto Sans (Indian scripts)" },
  { value: "inter", label: "Inter (Clean modern)" },
  { value: "jakarta", label: "Plus Jakarta Sans (Rounded)" },
  { value: "montserrat", label: "Montserrat (Bold captions)" },
  { value: "poppins", label: "Poppins (Friendly)" },
  { value: "bebas", label: "Bebas Neue (Impact)" },
  { value: "mono", label: "JetBrains Mono (Monospace)" },
];

export const CAPTION_FONT_STACK: Record<CaptionFont, string> = {
  noto: "var(--font-caption)",
  inter: "var(--font-inter), var(--font-caption), sans-serif",
  jakarta: "var(--font-plus-jakarta), var(--font-caption), sans-serif",
  montserrat: "var(--font-montserrat), var(--font-caption), sans-serif",
  poppins: "var(--font-poppins), var(--font-caption), sans-serif",
  bebas: "var(--font-bebas), var(--font-caption), sans-serif",
  mono: "var(--font-jetbrains), var(--font-caption), monospace",
};

export const DEFAULT_CAPTION_SETTINGS: CaptionSettings = {
  fontSize: 22,
  position: "bottom",
  font: "noto",
  highlightColor: "#FFFFFF",
  wordHighlight: true,
  captionStyle: "standard",
  animation: "none",
};

export const CAPTION_FONT_MIN = 14;
export const CAPTION_FONT_MAX = 48;
