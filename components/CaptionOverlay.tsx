"use client";

import { useMemo, type CSSProperties } from "react";
import { alignCueWords, findHighlightIndex } from "@/lib/subtitles/karaoke";
import type { Cue } from "@/lib/subtitles/types";
import { findActiveCue } from "@/lib/timeline/edit";
import { CAPTION_FONT_STACK, type CaptionSettings } from "@/lib/timeline/types";
import styles from "./CaptionOverlay.module.css";

type CaptionOverlayProps = {
  cues: Cue[];
  timeSec: number;
  settings: CaptionSettings;
  onSeek?: (timeSec: number) => void;
};

const isSpaceToken = (token: string) => /^\s+$/.test(token);

export function CaptionOverlay({ cues, timeSec, settings, onSeek }: CaptionOverlayProps) {
  const active = findActiveCue(cues, timeSec);
  const words = useMemo(() => (active ? alignCueWords(active) : []), [active]);
  const activeIndex = active && settings.wordHighlight ? findHighlightIndex(words, timeSec) : null;

  const tokens = useMemo(() => {
    if (!active) return [] as string[];
    return active.text.split(/(\s+)/).filter(Boolean);
  }, [active]);

  const isHormozi = settings.captionStyle === "hormozi";
  const isKaraoke = settings.captionStyle === "karaoke";
  const style = {
    "--karaoke-highlight": isHormozi ? "#FFD500" : settings.highlightColor,
    fontFamily: CAPTION_FONT_STACK[settings.font],
    fontSize: `${settings.fontSize}px`,
  } as CSSProperties;

  return (
    <div
      className={`${styles.overlay} ${styles[settings.position]} ${isHormozi ? styles.hormozi : ""} ${isKaraoke ? styles.karaoke : ""}`}
      style={style}
      aria-live="polite"
      aria-atomic="true"
    >
      {active ? (
        <span className={`${styles.caption} ${isHormozi ? styles.captionHormozi : ""}`} key={active.id}>
          {tokens.map((token, tokenIndex) => {
            if (isSpaceToken(token)) {
              return (
                <span className={styles.space} key={tokenIndex}>
                  {token}
                </span>
              );
            }

            const ordinal = tokens.slice(0, tokenIndex).filter((part) => !isSpaceToken(part)).length;
            const isActive = settings.wordHighlight && ordinal === activeIndex;
            const seekTime = words[ordinal]?.start;
            const canSeek = typeof onSeek === "function" && Number.isFinite(seekTime);
            return (
              <span
                className={isActive ? `${styles.word} ${styles.wordActive}` : styles.word}
                key={tokenIndex}
                role={canSeek ? "button" : undefined}
                tabIndex={canSeek ? 0 : undefined}
                onClick={canSeek ? () => onSeek(seekTime) : undefined}
                onKeyDown={
                  canSeek
                    ? (event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          onSeek(seekTime);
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
      ) : null}
    </div>
  );
}