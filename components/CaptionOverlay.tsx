
"use client";

import { useEffect, useMemo, useRef } from "react";
import { renderCaptionFrame, measureCaptionBounds, type CaptionBounds } from "@/lib/render/renderCaptionFrame";
import type { Cue } from "@/lib/subtitles/types";
import { findActiveCue } from "@/lib/timeline/edit";
import {
  CAPTION_FONT_STACK,
  type CaptionSettings,
} from "@/lib/timeline/types";
import styles from "./CaptionOverlay.module.css";

type CaptionOverlayProps = {
  cues: Cue[];
  timeSec: number;
  settings: CaptionSettings;
  onBounds?: (bounds: CaptionBounds | null) => void;
};

export function CaptionOverlay({
  cues,
  timeSec,
  settings,
  onBounds,
}: CaptionOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastBoundsKeyRef = useRef<string>("");
  const active = findActiveCue(cues, timeSec);
  const boundsCue = active ?? cues.find((c) => c.start > timeSec) ?? cues[cues.length - 1] ?? null;

  const fontFamily = CAPTION_FONT_STACK[settings.font] ?? "sans-serif";

  // Resolve the actual font-family so canvas text matches the selected font.
  const resolvedFontFamily = useMemo(() => {
    if (typeof document === "undefined") return fontFamily;

    const probe = document.createElement("span");
    probe.style.position = "absolute";
    probe.style.visibility = "hidden";
    probe.style.fontFamily = fontFamily;
    probe.textContent = "Aaఅఆ";

    document.body.appendChild(probe);

    const resolved = getComputedStyle(probe).fontFamily;
    probe.remove();

    return resolved || fontFamily;
  }, [fontFamily]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const parent = canvas.parentElement;
    if (!parent) return;

    const draw = () => {
      const dpr =
        typeof window !== "undefined"
          ? Math.max(1, window.devicePixelRatio || 1)
          : 1;

      // Use layout dimensions instead of the transformed visual dimensions.
      // This prevents double scaling in fullscreen mode.
      const width = Math.max(1, parent.clientWidth);
      const height = Math.max(1, parent.clientHeight);

      const pixelWidth = Math.round(width * dpr);
      const pixelHeight = Math.round(height * dpr);

      if (
        canvas.width !== pixelWidth ||
        canvas.height !== pixelHeight
      ) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Reset the drawing transform and clear the complete canvas.
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Draw using CSS-pixel coordinates.
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const style = {
        fontSize: settings.fontSize,
        position: settings.position,
        box: settings.box,
        fontFamily: resolvedFontFamily,
        captionStyleId: settings.captionStyle,
        highlightColor: settings.highlightColor,
        wordHighlight: settings.wordHighlight,
        animation: settings.animation,
      };
      renderCaptionFrame(ctx, active ?? null, timeSec, style, width, height);
      const measured = measureCaptionBounds(ctx, (active ?? boundsCue)?.text || "Caption", style, width, height);
      const key = `${measured.x.toFixed(1)}|${measured.y.toFixed(1)}|${measured.w.toFixed(1)}|${measured.h.toFixed(1)}`;
      if (key !== lastBoundsKeyRef.current) {
        lastBoundsKeyRef.current = key;
        onBounds?.(measured);
      }
    };

    draw();

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(draw)
        : null;

    resizeObserver?.observe(parent);

    return () => {
      resizeObserver?.disconnect();
    };
  }, [active, boundsCue, timeSec, settings, resolvedFontFamily, onBounds]);

  // Keep canvas mounted so bounds can be reported even when no cue is active.

  return (
    <div
      className={`${styles.overlay} ${styles[settings.position] ?? ""}`}
      aria-hidden="true"
    >
      <canvas
        ref={canvasRef}
        className={styles.canvas}
      />
    </div>
  );
}
