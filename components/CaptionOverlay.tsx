"use client";

import { useMemo, type CSSProperties } from "react";
import { alignCueWords, findActiveWordIndex } from "@/lib/subtitles/karaoke";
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
  const activeIndex = active && settings.wordHighlight ? findActiveWordIndex(words, timeSec) : null;

  const tokens = useMemo(() => {
    if (!active) return [] as string[];
    return active.text.split(/(\s+)/).filter(Boolean);
  }, [active]);

  const style = {
    "--karaoke-highlight": settings.highlightColor,
    fontFamily: CAPTION_FONT_STACK[settings.font],
    fontSize: `${settings.fontSize}px`,
  } as CSSProperties;

  return (
    <div
      className={`${styles.overlay} ${styles[settings.position]}`}
      style={style}
      aria-live="polite"
      aria-atomic="true"
    >
      {active ? (
        <span className={styles.caption} key={active.id}>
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
