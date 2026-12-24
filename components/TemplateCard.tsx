"use client";

import type { CSSProperties } from "react";
import type { CaptionStylePreset } from "@/lib/timeline/types";
import type { TranscribeMode } from "@/lib/sarvam/types";
import styles from "./TemplateCard.module.css";

type TemplateCardProps = {
  preset: CaptionStylePreset;
  selected: boolean;
  onSelect: (presetId: string) => void;
  mode: TranscribeMode;
};

const DEFAULT_SAMPLES: Record<TranscribeMode, [string, string]> = {
  transcribe: ["టోనీ", "స్టార్క్"],  // Native (Telugu script)
  translate: ["Tony", "Stark"],     // English
  translit: ["toni", "staark"],     // Roman
  codemix: ["Tony", "స్టార్క్"],   // Mixed (English + Telugu)
};

function Preview({ preset, mode }: { preset: CaptionStylePreset; mode: TranscribeMode }) {
  const [a, b] = DEFAULT_SAMPLES[mode];
  const id = preset.id;
  const base: CSSProperties = { fontWeight: preset.weight ?? 700, textTransform: preset.uppercase ? "uppercase" : undefined };

  const common = (extra?: CSSProperties): CSSProperties => ({ ...base, color: preset.textColor, ...extra });

  if (id === "punch-box") {
    return <span className={styles.sample}><span style={common()}>{a} </span><span style={{ ...common({ color: "#fff" }), background: "#F04E37", padding: "2px 8px", borderRadius: 8 }}>{b}</span></span>;
  }
  if (id === "mint-grow") {
    return <span className={styles.sample}><span style={common({ textShadow: "-1px -1px 0 #111,1px -1px 0 #111,-1px 1px 0 #111,1px 1px 0 #111" })}>{a} </span><span style={{ ...common({ color: "#34D399", transform: "scale(1.12)", display: "inline-block", textShadow: "-1px -1px 0 #111,1px -1px 0 #111,-1px 1px 0 #111,1px 1px 0 #111" }) }}>{b}</span></span>;
  }
  if (id === "fat-drop") {
    return <span className={styles.sample}><span style={common({ WebkitTextStroke: "1.5px #18181B", paintOrder: "stroke fill" })}>{a} </span><span style={{ ...common({ background: "linear-gradient(180deg,#F97316,#FACC15)", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", WebkitTextStroke: "1.5px #18181B", paintOrder: "stroke fill" }) }}>{b}</span></span>;
  }
  if (id === "sport-slant") {
    return <span className={styles.sample} style={{ transform: "skewX(-10deg)" }}><span style={common()}>{a} </span><span style={common({ color: "#FACC15" })}>{b}</span></span>;
  }
  if (id === "color-cycle") {
    return <span className={styles.sample}><span style={common({ WebkitTextStroke: "1px #111", paintOrder: "stroke fill" })}>{a} </span><span style={common({ color: "#F04E37", WebkitTextStroke: "1px #111", paintOrder: "stroke fill" })}>{b}</span></span>;
  }
  if (id === "hollow-fill") {
    return <span className={styles.sample}><span style={common({ color: "transparent", WebkitTextStroke: "1.5px #FFFFFF" })}>{a} </span><span style={common({ color: "#EC4899" })}>{b}</span></span>;
  }
  if (id === "one-word") {
    return <span className={styles.sample} style={{ fontSize: "20cqw" }}><span style={common({ color: "#FFFFFF" })}>{b}</span></span>;
  }
  if (id === "ring-focus") {
    return <span className={styles.sample}><span style={common()}>{a} </span><span style={{ ...common(), border: "2px solid #34D399", borderRadius: "999px", padding: "0 8px" }}>{b}</span></span>;
  }
  if (id === "bracket-focus") {
    return <span className={styles.sample}><span style={common({ color: "#9CA3AF" })}>{a} </span><span style={{ ...common({ color: "#FFFFFF" }), position: "relative", padding: "0 6px" }}><span style={{ position: "absolute", left: 0, top: 0, color: "#38BDF8", fontSize: "0.7em" }}>[</span>{b}<span style={{ position: "absolute", right: 0, bottom: 0, color: "#38BDF8", fontSize: "0.7em" }}>]</span></span></span>;
  }
  if (id === "wave-line") {
    return <span className={styles.sample}><span style={common()}>{a} </span><span style={{ ...common(), textDecoration: "underline wavy #FACC15", textUnderlineOffset: "4px" }}>{b}</span></span>;
  }
  if (id === "underline-bar") {
    return <span className={styles.sample}><span style={common()}>{a} </span><span style={{ ...common(), borderBottom: "4px solid #F04E37", paddingBottom: 2 }}>{b}</span></span>;
  }
  if (id === "pill-pop") {
    return <span className={styles.sample}><span style={common()}>{a} </span><span style={{ ...common({ color: "#111827" }), background: "#FFFFFF", padding: "2px 10px", borderRadius: 999 }}>{b}</span></span>;
  }
  if (id === "soft-focus") {
    return <span className={styles.sample}><span style={common({ color: "rgba(255,255,255,0.45)", filter: "blur(1.5px)" })}>{a} </span><span style={common({ color: "#FFFFFF" })}>{b}</span></span>;
  }
  if (id === "aurora-word") {
    return <span className={styles.sample}><span style={common()}>{a} </span><span style={{ ...common({ background: "linear-gradient(90deg,#8B5CF6,#EC4899,#F59E0B)", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }) }}>{b}</span></span>;
  }
  if (id === "serif-story") {
    return <span className={styles.sample}><span style={common()}>{a} </span><span style={common({ fontFamily: "Georgia, 'Times New Roman', serif", fontStyle: "italic", fontSize: "1.15em" })}>{b}</span></span>;
  }
  if (id === "hero-line") {
    return <span className={styles.sample} style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", lineHeight: 1.05 }}><span style={{ ...common({ fontSize: "0.55em", fontWeight: 600 }) }}>{a}</span><span style={{ ...common({ color: "#FACC15", fontSize: "1.2em", fontWeight: 800 }) }}>{b}</span></span>;
  }
  if (id === "glow-word") {
    return <span className={styles.sample}><span style={common()}>{a} </span><span style={common({ textShadow: "0 0 10px rgba(255,255,255,0.9), 0 0 20px rgba(255,255,255,0.6)" })}>{b}</span></span>;
  }
  if (id === "line-chips") {
    return <span className={styles.sample} style={{ display: "inline-flex", flexDirection: "column", gap: 4, alignItems: "center" }}><span style={{ ...common({ color: "#111827" }), background: "#FFFFFF", padding: "2px 8px", borderRadius: 6 }}>{a}</span><span style={{ ...common({ color: "#F04E37" }), background: "#FFFFFF", padding: "2px 8px", borderRadius: 6 }}>{b}</span></span>;
  }
  if (id === "terminal-type") {
    return <span className={`${styles.sample} ${styles.boxed}`} style={{ fontFamily: "ui-monospace, SFMono-Regular, monospace", background: "rgba(24,24,27,0.85)", color: "#FFFFFF", fontSize: "9cqw" }}><span style={{ color: "#34D399" }}>&gt; </span><span>{a} {b}</span><span style={{ color: "#34D399" }}>▋</span></span>;
  }
  if (id === "tight-grotesk") {
    const indic = /[\u0900-\u097F\u0B80-\u0BFF\u0C00-\u0C7F\u0C80-\u0CFF\u0D00-\u0D7F]/.test(`${a} ${b}`);
    return <span className={styles.sample} style={{ flexDirection: "column", gap: 4 }}>
      <span style={common({
        color: "#FFFFFF",
        fontFamily: "var(--font-space-grotesk), var(--font-hind-guntur), var(--font-noto-telugu), system-ui, sans-serif",
        fontWeight: 600,
        letterSpacing: indic ? "0em" : "-0.065em",
        lineHeight: indic ? 1.45 : 0.96,
        textShadow: "none",
        textTransform: "none",
      })}>
        <span style={{ color: "#FFFFFF" }}>{a} {b}</span>
      </span>
    </span>;
  }
  if ((id as string) === "festive-gold") {
    return (
      <span className={styles.sample} style={{ background: "#3B3B3B", borderRadius: 28, padding: "10px 18px", boxShadow: "0 8px 24px rgba(0,0,0,0.35)" }}>
        <span style={common({ fontWeight: 600, letterSpacing: "-0.02em", background: "linear-gradient(90deg,#DEC298,#C4A478,#A88961)", WebkitBackgroundClip: "text", color: "transparent" })}>{a} </span>
        <span style={common({ fontWeight: 600, letterSpacing: "-0.02em", color: "#D91E26" })}>{b}</span>
      </span>
    );
  }
  if (id === "telugu-serif") {
    return <span className={styles.sample}><span style={common({ fontFamily: "var(--font-noto-serif-telugu), var(--font-noto-telugu), serif" })}>{a} </span><span style={common({ color: preset.activeTextColor ?? preset.highlightColor ?? "#FFD166", fontFamily: "var(--font-noto-serif-telugu), var(--font-noto-telugu), serif" })}>{b}</span></span>;
  }
  // cinema-line (placeholder design)
  return <span className={styles.sample} style={{ letterSpacing: "0.18em", fontWeight: 400, textShadow: "0 2px 10px rgba(0,0,0,0.45)" }}><span style={common({ fontWeight: 400 })}>{a} {b}</span></span>;
}

export function TemplateCard({ preset, selected, onSelect, mode }: TemplateCardProps) {
  return (
    <button
      type="button"
      className={`${styles.card} ${selected ? styles.selected : ""}`}
      aria-pressed={selected}
      aria-label={`${preset.label} template`}
      onClick={() => onSelect(preset.id)}
    >
      <div className={styles.preview} aria-hidden="true">
        <Preview preset={preset} mode={mode} />
        {selected && <span className={styles.check}>✓</span>}
      </div>
      <div className={styles.meta}>
        <span className={styles.name}>{preset.label}</span>
        <span className={styles.desc}>{preset.description}</span>
      </div>
    </button>
  );
}
