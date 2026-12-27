import type { ProgressEffect, TitleEffect, VideoEffect, ZoomEffect } from "./types";

export const DEFAULT_EFFECT_FONT_FAMILY =
  'var(--font-noto-telugu), var(--font-anek-telugu), var(--font-noto-devanagari), var(--font-noto-tamil), var(--font-noto-kannada), var(--font-noto-malayalam), "Noto Sans Telugu", "Noto Sans", sans-serif';

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function easeOutCubic(t: number): number {
  const p = clamp01(t);
  return 1 - Math.pow(1 - p, 3);
}

export function easeInOutCubic(t: number): number {
  const p = clamp01(t);
  return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
}

export function getEffectProgress(timeSec: number, start: number, duration: number): number {
  if (!Number.isFinite(timeSec) || !Number.isFinite(start) || !Number.isFinite(duration) || duration <= 0) return 0;
  return clamp01((timeSec - start) / duration);
}

export function isEffectActive(timeSec: number, effect: Pick<VideoEffect, "start" | "duration">): boolean {
  if (!Number.isFinite(timeSec) || !Number.isFinite(effect.start) || !Number.isFinite(effect.duration)) return false;
  return effect.duration > 0 && timeSec >= effect.start && timeSec < effect.start + effect.duration;
}

export function getTitleVisibility(timeSec: number, effect: Pick<TitleEffect, "start" | "duration">): { alpha: number; slidePx: number; visible: boolean } {
  const duration = Math.max(0, effect.duration);
  if (!isEffectActive(timeSec, effect) || duration <= 0) return { alpha: 0, slidePx: 0, visible: false };
  const local = timeSec - effect.start;
  const edge = Math.min(0.25, duration / 4);
  const enter = edge > 0 ? clamp01(local / edge) : 1;
  const exit = edge > 0 ? clamp01((effect.start + duration - timeSec) / edge) : 1;
  const t = Math.min(enter, exit);
  const eased = easeOutCubic(t);
  return { alpha: eased, slidePx: (1 - eased) * -18, visible: true };
}

export function getZoomScale(timeSec: number, effects: VideoEffect[]): number {
  let scale = 1;
  for (const effect of effects) {
    if (effect.type !== "zoom" || !isEffectActive(timeSec, effect)) continue;
    scale = Math.max(scale, getPunchZoomScale(timeSec, effect));
  }
  return scale;
}

export function getPunchZoomScale(timeSec: number, effect: Pick<ZoomEffect, "start" | "duration" | "scale">): number {
  const duration = Math.max(0, effect.duration);
  const peak = Number.isFinite(effect.scale) && effect.scale > 0 ? effect.scale : 1.12;
  if (!isEffectActive(timeSec, effect) || duration <= 0) return 1;
  const p = getEffectProgress(timeSec, effect.start, duration);
  const phase = p <= 0.5 ? easeInOutCubic(p / 0.5) : 1 - easeInOutCubic((p - 0.5) / 0.5);
  return 1 + (peak - 1) * phase;
}

export type EffectsRenderOptions = {
  fontFamily?: string;
};

function splitGraphemes(text: string): string[] {
  const Seg = (Intl as unknown as { Segmenter?: typeof Intl.Segmenter }).Segmenter;
  if (Seg) {
    return Array.from(new Seg(undefined, { granularity: "grapheme" }).segment(text), (s) => s.segment);
  }
  return Array.from(text);
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const normalized = text.replace(/\r\n?/g, "\n").trim();
  if (!normalized) return [];
  const paragraphs = normalized.split("\n");
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) { if (lines.length) lines.push(""); continue; }
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth || !current) {
        if (ctx.measureText(candidate).width <= maxWidth) {
          current = candidate;
        } else {
          // hard-break long token
          const chars = splitGraphemes(word);
          let chunk = "";
          for (const ch of chars) {
            const next = chunk + ch;
            if (chunk && ctx.measureText(next).width > maxWidth) { lines.push(chunk); chunk = ch; }
            else chunk = next;
          }
          current = chunk;
        }
      } else {
        lines.push(current);
        if (ctx.measureText(word).width <= maxWidth) {
          current = word;
        } else {
          const chars = splitGraphemes(word);
          let chunk = "";
          for (const ch of chars) {
            const next = chunk + ch;
            if (chunk && ctx.measureText(next).width > maxWidth) { lines.push(chunk); chunk = ch; }
            else chunk = next;
          }
          current = chunk;
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines.length ? lines : [normalized];
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function renderTitleEffect(
  ctx: CanvasRenderingContext2D,
  effect: TitleEffect,
  timeSec: number,
  width: number,
  height: number,
  options: EffectsRenderOptions = {},
): void {
  const vis = getTitleVisibility(timeSec, effect);
  if (!vis.visible) return;

  const fontFamily = options.fontFamily || DEFAULT_EFFECT_FONT_FAMILY;
  const text = (effect.text || "").trim() || "Title";
  const padX = width * 0.04;
  const padY = height * 0.014;
  const maxTextW = width * 0.78;
  const fontPx = Math.max(14, Math.round(width * 0.038));
  const lineHeight = Math.round(fontPx * 1.35);

  ctx.save();
  ctx.globalAlpha *= vis.alpha;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 ${fontPx}px ${fontFamily}`;

  const lines = wrapText(ctx, text, maxTextW).slice(0, 4);
  const measured = Math.max(...lines.map((line) => ctx.measureText(line).width), fontPx);
  const boxW = Math.min(width * 0.86, measured + padX * 2);
  const boxH = lines.length * lineHeight + padY * 2;
  const x = (width - boxW) / 2;
  const y = height * 0.1 + vis.slidePx;
  const radius = Math.max(10, Math.round(width * 0.018));

  // shadow
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.28)";
  ctx.shadowBlur = Math.max(6, width * 0.012);
  ctx.shadowOffsetY = Math.max(2, height * 0.003);
  drawRoundedRect(ctx, x, y, boxW, boxH, radius);
  ctx.fillStyle = "rgba(0,0,0,0.62)";
  ctx.fill();
  ctx.restore();

  // border/accent
  drawRoundedRect(ctx, x, y, boxW, boxH, radius);
  ctx.strokeStyle = effect.color || "#D97757";
  ctx.lineWidth = Math.max(1.5, width * 0.003);
  ctx.stroke();

  ctx.fillStyle = "#FFFFFF";
  const centerX = width / 2;
  const startY = y + boxH / 2 - ((lines.length - 1) * lineHeight) / 2;
  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], centerX, startY + i * lineHeight);
  }
  ctx.restore();
}

export function renderProgressEffect(
  ctx: CanvasRenderingContext2D,
  effect: ProgressEffect,
  timeSec: number,
  width: number,
  height: number,
): void {
  if (!isEffectActive(timeSec, effect)) return;
  const progress = getEffectProgress(timeSec, effect.start, effect.duration);
  const barH = Math.max(4, Math.round(height * 0.008));
  const x = width * 0.04;
  const y = height * 0.035;
  const w = width * 0.92;
  const radius = barH / 2;

  ctx.save();
  drawRoundedRect(ctx, x, y, w, barH, radius);
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  ctx.fill();

  const fillW = Math.max(0, w * progress);
  if (fillW > 0) {
    drawRoundedRect(ctx, x, y, fillW, barH, radius);
    ctx.fillStyle = effect.color || "#D97757";
    ctx.fill();
  }
  ctx.restore();
}

export function renderEffectsFrame(
  ctx: CanvasRenderingContext2D,
  effects: VideoEffect[] | undefined | null,
  timeSec: number,
  width: number,
  height: number,
  options: EffectsRenderOptions = {},
): void {
  if (!effects || effects.length === 0) return;
  for (const effect of effects) {
    if (effect.type === "title") renderTitleEffect(ctx, effect, timeSec, width, height, options);
    else if (effect.type === "progress") renderProgressEffect(ctx, effect, timeSec, width, height);
    // zoom is applied to video, not drawn as an overlay
  }
}

export function getActiveZoomEffect(effects: VideoEffect[] | undefined | null, timeSec: number): ZoomEffect | null {
  if (!effects) return null;
  let picked: ZoomEffect | null = null;
  for (const effect of effects) {
    if (effect.type !== "zoom" || !isEffectActive(timeSec, effect)) continue;
    if (!picked || getPunchZoomScale(timeSec, effect) >= getPunchZoomScale(timeSec, picked)) picked = effect;
  }
  return picked;
}
