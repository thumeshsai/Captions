"use client";

import { useMemo, type CSSProperties } from "react";
import { alignCueWords, findHighlightIndex } from "@/lib/subtitles/karaoke";
import type { Cue } from "@/lib/subtitles/types";
import { findActiveCue } from "@/lib/timeline/edit";
import {
  CAPTION_FONT_STACK,
  getCaptionStylePreset,
  type CaptionSettings,
} from "@/lib/timeline/types";
import styles from "./CaptionOverlay.module.css";

type CaptionOverlayProps = {
  cues: Cue[];
  timeSec: number;
  settings: CaptionSettings;
  onSeek?: (timeSec: number) => void;
};



const isSpaceToken = (token: string) => /^\s+$/.test(token);
const INDIC_CHAR = /[\u0980-\u0DFF]/;

export function CaptionOverlay({
  cues,
  timeSec,
  settings,
  onSeek,
}: CaptionOverlayProps) {
  const active = findActiveCue(cues, timeSec);
  const words = useMemo(() => (active ? alignCueWords(active) : []), [active]);
  const activeIndex =
    active && settings.wordHighlight ? findHighlightIndex(words, timeSec) : null;

  const preset = getCaptionStylePreset(settings.captionStyle);

  const tokens = useMemo(() => {
    if (active) return active.text.split(/(\s+)/).filter(Boolean);
    return [] as string[];
  }, [active]);

  const animation = settings.animation || preset.animation || "none";
  const modeClass = (styles as Record<string, string>)[preset.mode] || "";
  const animClass =
    (styles as Record<string, string>)[`anim_${animation.replace(/-/g, "_")}`] || "";
  const sampleForScript = (active?.text ?? "").trim();
  const isIndic = INDIC_CHAR.test(sampleForScript);

  const style: CSSProperties & Record<string, string | number | undefined> = {
    "--karaoke-highlight": preset.highlightColor || settings.highlightColor,
    "--caption-text": preset.textColor || "#FFFFFF",
    "--caption-active-text": preset.activeTextColor || "",
    "--caption-bg": preset.captionBg || "transparent",
    "--caption-stroke": preset.strokeColor || "rgba(0,0,0,0.9)",
    "--caption-size": String(settings.fontSize),
    fontFamily: CAPTION_FONT_STACK[settings.font],
    fontWeight: preset.weight || undefined,
    textTransform: preset.uppercase ? "uppercase" : undefined,
  };

  // Match TemplateCard special previews
  if (preset.id === "clean-outline") {
    style["--caption-stroke"] = "transparent";
    (style as CSSProperties).textShadow = "-2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 2px 2px 0 #000, 0 2px 6px rgba(0,0,0,0.45)";
  } else if (preset.id === "neon-pop") {
    (style as CSSProperties).textShadow = `0 0 6px ${preset.highlightColor || "#7CFF6B"}, 0 0 14px ${preset.highlightColor || "#7CFF6B"}, 0 0 28px rgba(124,255,107,0.35)`;
  } else if (preset.id === "gradient-pop") {
    (style as CSSProperties).background = "linear-gradient(90deg, #ff4fd8, #7c5cff)";
    (style as CSSProperties & { WebkitBackgroundClip?: string }).WebkitBackgroundClip = "text";
    (style as CSSProperties).backgroundClip = "text";
    (style as CSSProperties).color = "transparent";
    style["--caption-text"] = "transparent";
  } else if (preset.id === "obsidian-frame") {
    style["--caption-border-color"] = preset.highlightColor || "#E8C868";
  }

  const overlayClassName = [
    styles.overlay,
    styles[settings.position],
    modeClass,
    animClass,
    isIndic ? styles.indic : "",
  ]
    .filter(Boolean)
    .join(" ");

  if (!active) {
    return (
      <div
        className={overlayClassName}
        style={style}
        data-animation={animation}
        aria-live="polite"
        aria-atomic="true"
        lang={isIndic ? "te" : "en"}
      />
    );
  }

  const shouldPopCaption = preset.mode === "hormozi" || preset.mode === "mrbeast";

  return (
    <div
      className={overlayClassName}
      style={style}
      data-animation={animation}
      aria-live="polite"
      aria-atomic="true"
      lang={isIndic ? "te" : "en"}
    >
      <span
        className={`${styles.caption} ${shouldPopCaption ? styles.captionPop : ""}`}
        key={active.id}
      >
        {tokens.map((token, tokenIndex) => {
          if (isSpaceToken(token)) {
            return (
              <span className={styles.space} key={tokenIndex}>
                {token}
              </span>
            );
          }

          const ordinal = tokens
            .slice(0, tokenIndex)
            .filter((part) => !isSpaceToken(part)).length;
          const isActive = settings.wordHighlight && ordinal === activeIndex;
          const isSpoken =
            settings.wordHighlight &&
            activeIndex !== null &&
            ordinal < activeIndex;
          const seekTime = words[ordinal]?.start;
          const canSeek = Boolean(
            typeof onSeek === "function" && Number.isFinite(seekTime)
          );

          return (
            <span
              key={tokenIndex}
              data-spoken={isSpoken ? "true" : undefined}
              className={`${styles.word} ${isActive ? styles.wordActive : ""}`}
              role={canSeek ? "button" : undefined}
              tabIndex={canSeek ? 0 : undefined}
              onClick={canSeek ? () => onSeek?.(seekTime!) : undefined}
              onKeyDown={
                canSeek
                  ? (event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onSeek?.(seekTime!);
                      }
                    }
                  : undefined
              }
            >
              {token}
            </span>
          );
        })}
      </span>
    </div>
  );
}