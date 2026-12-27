import { alignCueWords, findHighlightIndex } from "../subtitles/karaoke";
import type { Cue } from "../subtitles/types";
import { getCaptionStylePreset, type CaptionStylePreset } from "../timeline/types";

export type RenderCaptionStyle = {
  fontSize: number; // base font size (e.g. 28). Effective size is baseFont * (box.scale ?? 1) * 0.0022 * width.
  position?: "top" | "middle" | "bottom";
  box?: { cx: number; cy: number; scale: number };
  fontFamily: string; // resolved CSS font-family string
  captionStyleId: string;
  highlightColor: string;
  wordHighlight: boolean;
  animation: string;
  textColor?: string;
  outlineColor?: string;
  outlineWidth?: number;
  shadowBlur?: number;
  shadowColor?: string;
  shadowOffsetY?: number;
  background?: { type: "none" } | { type: "solid"; color: string } | { type: "gradient"; colors: [string, string]; angleDeg?: number } | { type: "image"; assetId: string; opacity?: number };
  backgroundImage?: CanvasImageSource | null;
};

export type CaptionBounds = { x: number; y: number; w: number; h: number };

export type CaptionLayoutLine = {
  tokens: string[];
  widths: number[];
  total: number;
  wordOrdinals: number[];
};

export type CaptionLayout = {
  lines: CaptionLayoutLine[];
  lineHeight: number;
  totalTextH: number;
  anchorY: number; // y of first line center
  maxWidth: number;
  fontPx: number;
};

const INDIC_RE = /[\u0980-\u0DFF]/;
export function isIndicText(text: string): boolean {
  return INDIC_RE.test(text);
}

export function segmentWords(text: string): string[] {
  const Seg = (Intl as unknown as { Segmenter?: typeof Intl.Segmenter }).Segmenter;
  if (Seg) {
    const seg = new Seg(undefined, { granularity: "word" });
    const out: string[] = [];
    for (const part of seg.segment(text)) {
      const p = part as Intl.SegmentData & { isWordLike?: boolean };
      if (p.isWordLike) out.push(p.segment);
      else if (p.segment.trim()) out.push(p.segment);
    }
    if (out.length) return out;
  }
  return text.split(/\s+/).filter(Boolean);
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function computeAnimation(
  animation: string,
  elapsedSec: number,
  remainingSec: number = Number.POSITIVE_INFINITY,
): { scale: number; alpha: number; offsetY: number; blurPx: number } {
  const t = clamp01(elapsedSec / 0.22);
  let scale = 1;
  let alpha = 1;
  let offsetY = 0;
  let blurPx = 0;
  switch (animation) {
    case "pop-in":
      scale = 0.82 + 0.18 * easeOutCubic(t);
      alpha = clamp01(t * 2.5);
      break;
    case "bounce":
      scale = t < 0.6 ? 0.92 + 0.14 * (t / 0.6) : 1.06 - 0.06 * ((t - 0.6) / 0.4);
      offsetY = t < 0.6 ? (1 - t / 0.6) * 14 : 0;
      alpha = clamp01(t * 3);
      break;
    case "fade":
      alpha = t;
      break;
    case "fade-out":
      alpha = clamp01(remainingSec / 0.22);
      break;
    case "slide-up":
      offsetY = (1 - easeOutCubic(t)) * 18;
      alpha = t;
      break;
    case "slide-down":
      offsetY = -(1 - easeOutCubic(t)) * 18;
      alpha = t;
      break;
    case "scale-in":
      scale = 0.86 + 0.14 * easeOutCubic(t);
      alpha = t;
      break;
    case "blur-in":
      alpha = clamp01(t * 1.4);
      blurPx = (1 - t) * 7;
      break;
    case "elastic":
      scale = t < 1 ? 0.72 + 0.28 * (1 - Math.pow(1 - t, 3)) + 0.08 * Math.sin(t * Math.PI) : 1;
      alpha = clamp01(t * 2);
      break;
    case "glitch":
      alpha = clamp01(t * 4);
      offsetY = t < 0.25 ? (Math.sin(elapsedSec * 90) * 2) : 0;
      scale = t < 0.25 ? 1 + Math.sin(elapsedSec * 70) * 0.01 : 1;
      break;
    case "neon-glow":
    case "text-3d":
    case "typewriter":
    case "word-highlight":
    case "karaoke-sweep":
    case "highlight-box":
      alpha = clamp01(t * 3);
      break;
    case "static":
    case "none":
    default:
      break;
  }
  return { scale, alpha, offsetY, blurPx };
}

function easeOutCubic(t: number): number {
  const p = clamp01(t);
  return 1 - Math.pow(1 - p, 3);
}

function splitGraphemes(text: string): string[] {
  const Seg = (Intl as unknown as { Segmenter?: typeof Intl.Segmenter }).Segmenter;
  if (Seg) {
    const seg = new Seg(undefined, { granularity: "grapheme" });
    return Array.from(seg.segment(text), (s) => s.segment);
  }
  return Array.from(text);
}

function normalizedWords(cue: Cue, preset: CaptionStylePreset): string[] {
  const source = cue.words?.length ? cue.words.map((w) => w.text) : segmentWords(cue.text || "");
  const indic = isIndicText(cue.text || "");
  const upper = !!preset.uppercase && !indic;
  return (source.length ? source : (cue.text || "").split(/\s+/).filter(Boolean)).map((t) =>
    upper ? t.toUpperCase() : t,
  );
}

function getIndicForLine(text: string): boolean {
  return /[\u0900-\u097F\u0B80-\u0BFF\u0C00-\u0C7F\u0C80-\u0CFF\u0D00-\u0D7F]/.test(text);
}

function tightGroteskLetterSpacingPx(fontPx: number, lineText: string): number {
  // Letter-spacing must be -0.065em ONLY for Latin script. For Indic, force 0.
  if (getIndicForLine(lineText)) return 0;
  // For Latin text below 24px effective size, relax to -0.03em.
  const em = fontPx < 24 ? -0.03 : -0.065;
  return em * fontPx;
}

function getBaseLayout(text: string, style: RenderCaptionStyle, preset: CaptionStylePreset, width: number, height: number, ctx: CanvasRenderingContext2D) {
  const indic = isIndicText(text);
  const upper = !!preset.uppercase && !indic;
  const boxScale = Math.min(3, Math.max(0.4, style.box?.scale ?? 1));
  const baseFont = style.fontSize || preset.fontSize || 28;
  let fontPx = Math.max(10, baseFont * boxScale * 0.0022 * width);
  let lineHeight = fontPx * (indic ? 1.45 : 1.35);

  if (preset.id === "tight-grotesk") {
    // Fluid size: clamp(38, 5% of frame width, 70) in px at 1080px reference, scaled by frameWidth/1080, then multiplied by box scale.
    const ref = Math.min(70, Math.max(38, width * 0.05)); // 5% of frame width, clamped 38..70
    fontPx = ref * (width / 1080) * boxScale;
    // keep readable minimum
    fontPx = Math.max(10, fontPx);
    lineHeight = fontPx * (indic ? 1.45 : 0.96);
  }

  const weight = preset.weight ?? 700;
  // Fixed wrap width (about 90%) measured before scaling in layout units.
  const maxWidth = width * 0.9;
  ctx.save();
  ctx.font = `${weight} ${fontPx}px ${style.fontFamily}`;
  const cueWords = segmentWords(text);
  const renderWords = (cueWords.length ? cueWords : text.split(/\s+/).filter(Boolean)).map((t) => (upper ? t.toUpperCase() : t));
  const anyCtx = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  const prevLS = anyCtx.letterSpacing;
  if (preset.id === "tight-grotesk" && !indic && "letterSpacing" in ctx) {
    // Measure with the same spacing used for drawing (Latin only; per-line handled approximately).
    const ls = tightGroteskLetterSpacingPx(fontPx, renderWords.join(" "));
    anyCtx.letterSpacing = `${ls}px`;
  }
  const lines = buildLines(ctx, renderWords, maxWidth);
  if ("letterSpacing" in ctx) anyCtx.letterSpacing = prevLS ?? "0px";
  ctx.restore();
  const totalTextH = Math.max(lineHeight, lines.length * lineHeight);
  const cx = style.box?.cx ?? 0.5;
  const cy = style.box?.cy ?? (style.position === "top" ? 0.15 : style.position === "middle" ? 0.5 : 0.78);
  let anchorY = cy * height - totalTextH / 2 + lineHeight / 2;
  // clamp block inside frame
  const top = anchorY - lineHeight / 2;
  const bottom = top + totalTextH;
  if (top < 4) anchorY += (4 - top);
  if (bottom > height - 4) anchorY -= (bottom - (height - 4));
  return { indic, upper, fontPx, lineHeight, weight, maxWidth, lines, totalTextH, anchorY, cx, cy, scale: boxScale, renderWords };
}

export function measureCaptionBounds(
  ctx: CanvasRenderingContext2D,
  text: string,
  style: RenderCaptionStyle,
  width: number,
  height: number,
): CaptionBounds {
  const preset = getCaptionStylePreset(style.captionStyleId);
  const layout = getBaseLayout(text || "Caption", style, preset, width, height, ctx);
  const { lines, lineHeight, totalTextH, anchorY, cx, fontPx } = layout;
  const maxLineW = lines.reduce((m, l) => Math.max(m, l.total), 0);
  // Include padding/stroke/shadow extents (approx, practical).
  const padX = fontPx * 0.55;
  const padY = fontPx * 0.35;
  const shadow = fontPx * 0.25;
  return {
    x: cx * width - maxLineW / 2 - padX - shadow,
    y: anchorY - lineHeight / 2 - padY - shadow,
    w: maxLineW + padX * 2 + shadow * 2,
    h: totalTextH + padY * 2 + shadow * 2,
  };
}

export function measureCaptionLayout(
  ctx: CanvasRenderingContext2D,
  text: string,
  style: RenderCaptionStyle,
  width: number,
  height: number,
): CaptionLayout {
  const preset = getCaptionStylePreset(style.captionStyleId);
  const l = getBaseLayout(text, style, preset, width, height, ctx);
  return { lines: l.lines, lineHeight: l.lineHeight, totalTextH: l.totalTextH, anchorY: l.anchorY, maxWidth: l.maxWidth, fontPx: l.fontPx };
}

function buildLines(ctx: CanvasRenderingContext2D, tokens: string[], maxWidth: number): CaptionLayoutLine[] {
  const spaceW = ctx.measureText(" ").width;
  const lines: CaptionLayoutLine[] = [];
  let current: CaptionLayoutLine = { tokens: [], widths: [], total: 0, wordOrdinals: [] };
  tokens.forEach((token, idx) => {
    const w = ctx.measureText(token).width;
    const nextTotal = current.tokens.length === 0 ? w : current.total + spaceW + w;
    if (current.tokens.length > 0 && nextTotal > maxWidth) {
      lines.push(current);
      current = { tokens: [token], widths: [w], total: w, wordOrdinals: [idx] };
    } else {
      current.tokens.push(token);
      current.widths.push(w);
      current.total = nextTotal;
      current.wordOrdinals.push(idx);
    }
  });
  if (current.tokens.length) lines.push(current);
  return lines;
}

function drawCaptionBackground(ctx: CanvasRenderingContext2D, style: RenderCaptionStyle, bounds: { x: number; y: number; w: number; h: number }) {
  const bg = style.background;
  if (!bg || bg.type === "none") return;
  const padX = Math.max(8, bounds.h * 0.18);
  const padY = Math.max(6, bounds.h * 0.14);
  const x = bounds.x - padX;
  const y = bounds.y - padY;
  const w = bounds.w + padX * 2;
  const h = bounds.h + padY * 2;
  const r = Math.min(18, h * 0.2);
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, r);
  ctx.clip();
  if (bg.type === "solid") {
    ctx.fillStyle = bg.color;
    ctx.fillRect(x, y, w, h);
  } else if (bg.type === "gradient") {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, bg.colors[0]);
    g.addColorStop(1, bg.colors[1]);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
  } else if (bg.type === "image" && style.backgroundImage) {
    ctx.globalAlpha *= bg.opacity ?? 1;
    ctx.drawImage(style.backgroundImage, x, y, w, h);
  }
  ctx.restore();
}

type WordRect = { x: number; y: number; w: number; h: number; lineIndex: number; tokenIndex: number; ordinal: number; token: string };

function collectWordRects(lines: CaptionLayoutLine[], centerX: number, anchorY: number, lineHeight: number): WordRect[] {
  const rects: WordRect[] = [];
  lines.forEach((line, lineIndex) => {
    const spaceW = line.tokens.length > 1 ? (line.total - line.widths.reduce((a, b) => a + b, 0)) / (line.tokens.length - 1) : 0;
    let x = centerX - line.total / 2;
    const y = anchorY + lineIndex * lineHeight;
    line.tokens.forEach((token, tokenIndex) => {
      const w = line.widths[tokenIndex];
      rects.push({ x, y, w, h: lineHeight, lineIndex, tokenIndex, ordinal: line.wordOrdinals[tokenIndex], token });
      x += w + (tokenIndex < line.tokens.length - 1 ? spaceW : 0);
    });
  });
  return rects;
}

function fitFontSize(ctx: CanvasRenderingContext2D, text: string, weight: number, fontFamily: string, maxWidth: number, maxPx: number, minPx: number): number {
  let size = maxPx;
  while (size > minPx) {
    ctx.font = `${weight} ${size}px ${fontFamily}`;
    if (ctx.measureText(text).width <= maxWidth) return size;
    size -= 1;
  }
  return minPx;
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
}

function drawToken(ctx: CanvasRenderingContext2D, token: string, x: number, y: number, opts: { fill: string | CanvasGradient; stroke?: string; strokeWidth?: number; shadowColor?: string; shadowBlur?: number; shadowOffsetY?: number; alpha?: number; }): void {
  ctx.save();
  ctx.globalAlpha *= opts.alpha ?? 1;
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  if (opts.shadowColor || opts.shadowBlur || opts.shadowOffsetY) {
    ctx.shadowColor = opts.shadowColor ?? "transparent";
    ctx.shadowBlur = opts.shadowBlur ?? 0;
    ctx.shadowOffsetY = opts.shadowOffsetY ?? 0;
  }
  const sw = opts.strokeWidth ?? 0;
  if (sw > 0 && opts.stroke) {
    ctx.lineWidth = sw;
    ctx.strokeStyle = opts.stroke;
    ctx.strokeText(token, x, y);
  }
  // reset shadow for fill to avoid double-darkening, then reapply when needed
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  if (opts.shadowColor && (opts.shadowBlur ?? 0) > 0) {
    ctx.shadowColor = opts.shadowColor;
    ctx.shadowBlur = opts.shadowBlur ?? 0;
    ctx.shadowOffsetY = opts.shadowOffsetY ?? 0;
  }
  ctx.fillStyle = opts.fill;
  ctx.fillText(token, x, y);
  ctx.restore();
}

function colorCycle(index: number): string {
  const colors = ["#10B981", "#F04E37", "#FACC15"];
  return colors[((index % colors.length) + colors.length) % colors.length];
}

function getWordProgress(cue: Cue, ordinal: number, timeSec: number): { start: number; end: number; p: number } {
  const words = alignCueWords(cue);
  const w = words[Math.max(0, Math.min(words.length - 1, ordinal))];
  const start = w?.start ?? cue.start;
  const end = w?.end ?? cue.end;
  const p = clamp01((timeSec - start) / Math.max(0.001, end - start));
  return { start, end, p };
}

function getActiveRect(rects: WordRect[], activeIndex: number): WordRect | null {
  if (activeIndex < 0) return null;
  return rects.find((r) => r.ordinal === activeIndex) ?? null;
}

function getPreviousRect(rects: WordRect[], activeIndex: number): WordRect | null {
  if (activeIndex <= 0) return null;
  return rects.find((r) => r.ordinal === activeIndex - 1) ?? getActiveRect(rects, activeIndex);
}

function getSlidingRect(current: WordRect, previous: WordRect | null, cue: Cue, activeIndex: number, timeSec: number): { x: number; y: number; w: number; h: number } {
  if (!previous || previous.ordinal === current.ordinal) return { x: current.x, y: current.y, w: current.w, h: current.h };
  const { start } = getWordProgress(cue, activeIndex, timeSec);
  const t = easeOutCubic(clamp01((timeSec - start) / 0.1)); // slide/snap over ~100ms
  return {
    x: lerp(previous.x, current.x, t),
    y: lerp(previous.y, current.y, t),
    w: lerp(previous.w, current.w, t),
    h: lerp(previous.h, current.h, t),
  };
}

function drawWave(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, color: string, thickness: number): void {
  const amp = Math.max(2, thickness * 1.2);
  const waveLen = Math.max(10, thickness * 6);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = thickness;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(x, y);
  for (let px = 0; px <= w; px += 2) {
    const yy = y + Math.sin((px / waveLen) * Math.PI * 2) * amp * 0.35;
    ctx.lineTo(x + px, yy);
  }
  ctx.stroke();
  ctx.restore();
}

function drawRing(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, progress: number): void {
  // Hand-drawn-ish oval ring: animated stroke draw, then move to next word.
  const cx = x + w / 2;
  const cy = y;
  const rx = w / 2 + h * 0.32;
  const ry = h * 0.58;
  const start = -Math.PI * 0.85;
  const end = start + Math.PI * 2 * clamp01(progress);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, h * 0.055);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  // Slight wobble for hand-drawn feel.
  const steps = 90;
  let started = false;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = start + (Math.PI * 2) * t;
    if (ang > end) break;
    const wobbleX = 1 + Math.sin(t * Math.PI * 5 + 0.4) * 0.012;
    const wobbleY = 1 + Math.cos(t * Math.PI * 4 + 0.2) * 0.012;
    const px = cx + Math.cos(ang) * rx * wobbleX;
    const py = cy + Math.sin(ang) * ry * wobbleY;
    if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.restore();
}

function drawBrackets(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  const padX = h * 0.18;
  const padY = h * 0.14;
  const bx = x - padX;
  const by = y - h / 2 - padY;
  const bw = w + padX * 2;
  const bh = h + padY * 2;
  const len = Math.min(bw, bh) * 0.28;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, h * 0.06);
  ctx.lineCap = "round";
  ctx.beginPath();
  // top-left
  ctx.moveTo(bx, by + len); ctx.lineTo(bx, by); ctx.lineTo(bx + len, by);
  // top-right
  ctx.moveTo(bx + bw - len, by); ctx.lineTo(bx + bw, by); ctx.lineTo(bx + bw, by + len);
  // bottom-right
  ctx.moveTo(bx + bw, by + bh - len); ctx.lineTo(bx + bw, by + bh); ctx.lineTo(bx + bw - len, by + bh);
  // bottom-left
  ctx.moveTo(bx + len, by + bh); ctx.lineTo(bx, by + bh); ctx.lineTo(bx, by + bh - len);
  ctx.stroke();
  ctx.restore();
}
// Applies the user's colour, outline and shadow choices over a style's built-in look.
function withUser(style: RenderCaptionStyle, base: Parameters<typeof drawToken>[4]): Parameters<typeof drawToken>[4] {
  const o = { ...base };
  if (style.textColor) o.fill = style.textColor;
  if (style.outlineColor) o.stroke = style.outlineColor;
  if (typeof style.outlineWidth === "number") {
    o.strokeWidth = style.outlineWidth;
    o.stroke = style.outlineColor ?? o.stroke ?? "rgba(0,0,0,0.85)";
  }
  if (typeof style.shadowBlur === "number") {
    o.shadowBlur = style.shadowBlur;
    o.shadowColor = style.shadowColor ?? "rgba(0,0,0,0.6)";
    o.shadowOffsetY = style.shadowOffsetY ?? 0;
  }
  return o;
}

export function renderCaptionFrame(
  ctx: CanvasRenderingContext2D,
  cue: Cue | null | undefined,
  timeSec: number,
  input: RenderCaptionStyle,
  width: number,
  height: number,
): CaptionBounds | null {
  if (!cue) return null;
  // Slider values are preview pixels (about 225px wide); scale them so export matches.
  const unit = width / 225;
  const px = (v?: number) => (typeof v === "number" ? v * unit : undefined);
  const style: RenderCaptionStyle = { ...input, outlineWidth: px(input.outlineWidth), shadowBlur: px(input.shadowBlur), shadowOffsetY: px(input.shadowOffsetY) };
  const rawText = cue.text || "";
  if (!rawText.trim()) return null;

  const preset = getCaptionStylePreset(style.captionStyleId);
  const id = preset.id;
  const layout = getBaseLayout(rawText, style, preset, width, height, ctx);
  const { indic, fontPx: fontPxBase, lineHeight, weight, lines, totalTextH, anchorY, cx } = layout;
  const fontFamily = style.fontFamily;
  const baseText = style.textColor || preset.textColor || "#FFFFFF";

  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";

  // Global entry/exit animation (applies to preview + export).
  const elapsedCue = Math.max(0, timeSec - (cue.start ?? 0));
  const remainingCue = Math.max(0, (cue.end ?? 0) - timeSec);
  const anim = computeAnimation(String(style.animation || "none"), elapsedCue, remainingCue);
  const animCx = width / 2;
  const animCy = (style.box?.cy ?? 0.78) * height;
  ctx.globalAlpha *= anim.alpha;
  ctx.translate(animCx, animCy + anim.offsetY);
  ctx.scale(anim.scale, anim.scale);
  ctx.translate(-animCx, -animCy);
  if (anim.blurPx > 0) ctx.filter = `blur(${anim.blurPx}px)`;

  // Special case: one-word shows a single word at a time.
  if (id === "one-word") {
    const words = normalizedWords(cue, preset);
    const aligned = alignCueWords(cue);
    const active = style.wordHighlight ? findHighlightIndex(aligned, timeSec) : Math.max(0, words.length - 1);
    const idx = active !== null && active >= 0 ? Math.min(active, words.length - 1) : 0;
    const token = words[idx] || "";
    if (!token) { ctx.restore(); return null; }
    const onePx = Math.max(fontPxBase, fontPxBase * 1.35);
    const fitted = fitFontSize(ctx, token, 900, fontFamily, width * 0.86, onePx, Math.max(12, onePx * 0.5));
    ctx.font = `900 ${fitted}px ${fontFamily}`;
    const w = ctx.measureText(token).width;
    const x = cx * width - w / 2;
    const y = (style.box?.cy ?? (style.position === "top" ? 0.18 : style.position === "middle" ? 0.5 : 0.8)) * height;
    const p = getWordProgress(cue, idx, timeSec);
    const punch = 0.92 + 0.08 * easeOutCubic(clamp01((timeSec - p.start) / 0.12));
    const alpha = clamp01((timeSec - p.start) / 0.08);
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(width / 2, y);
    ctx.scale(punch, punch);
    ctx.translate(-width / 2, -y);
    if (style.background && style.background.type !== "none") { drawCaptionBackground(ctx, style, { x, y: y - fitted / 2, w, h: fitted }); }
    drawToken(ctx, token, x, y, { fill: style.textColor || style.highlightColor || "#FFFFFF", stroke: style.outlineColor, strokeWidth: typeof style.outlineWidth === "number" ? style.outlineWidth : 0, shadowColor: style.shadowColor ?? "rgba(0,0,0,0.55)", shadowBlur: typeof style.shadowBlur === "number" ? style.shadowBlur : Math.max(2, fitted * 0.06), shadowOffsetY: typeof style.shadowOffsetY === "number" ? style.shadowOffsetY : Math.max(1, fitted * 0.03) });
    ctx.restore();
    ctx.restore();
    return null;
  }

  // Hero Stack: small top context, big hero middle, small bottom context.
  if (id === "hero-stack") {
    const words = normalizedWords(cue, preset);
    const n = words.length;
    const heroCount = n >= 5 ? 2 : 1;
    const heroStart = Math.max(0, Math.floor((n - heroCount) / 2));
    const topText = words.slice(0, heroStart).join(" ");
    const heroText = words.slice(heroStart, heroStart + heroCount).join(" ");
    const bottomText = words.slice(heroStart + heroCount).join(" ");
    const topPx = Math.max(10, fontPxBase * 0.58);
    const heroPx = Math.max(12, fontPxBase * 1.45);
    const bottomPx = Math.max(10, fontPxBase * 0.58);
    const centerY = (style.box?.cy ?? (style.position === "top" ? 0.28 : style.position === "middle" ? 0.54 : 0.72)) * height;
    const elapsed = Math.max(0, timeSec - cue.start);
    const topAlpha = clamp01(elapsed / 0.18);
    const heroT = clamp01((elapsed - 0.06) / 0.18);
    const bottomAlpha = clamp01((elapsed - 0.12) / 0.18);
    const heroScale = 0.9 + 0.1 * easeOutCubic(heroT);
    const heroAlpha = heroT;

    if (style.background && style.background.type !== "none") {
      ctx.font = `800 ${heroPx}px ${fontFamily}`;
      const bw = Math.min(width * 0.86, ctx.measureText(heroText).width);
      ctx.font = `600 ${topPx}px ${fontFamily}`;
      const tw = ctx.measureText(topText).width;
      ctx.font = `600 ${bottomPx}px ${fontFamily}`;
      const btw = ctx.measureText(bottomText).width;
      const w = Math.max(bw, tw, btw);
      const h = topPx * 0.9 + heroPx * 1.15 + bottomPx * 0.9;
      drawCaptionBackground(ctx, style, { x: cx * width - w / 2, y: centerY - heroPx * 0.75, w, h });
    }

    if (topText) {
      ctx.save();
      ctx.font = `600 ${topPx}px ${fontFamily}`;
      const tw = ctx.measureText(topText).width;
      ctx.globalAlpha *= topAlpha;
      drawToken(ctx, topText, cx * width - tw / 2, centerY - heroPx * 0.62, withUser(style, { fill: "#FFFFFF", shadowColor: "rgba(0,0,0,0.5)", shadowBlur: topPx * 0.08, shadowOffsetY: 1, alpha: 1 }));
      ctx.restore();
    }

    if (heroText) {
      ctx.save();
      const heroWeight = 800;
      const fitted = fitFontSize(ctx, heroText, heroWeight, fontFamily, width * 0.86, heroPx, Math.max(14, heroPx * 0.55));
      ctx.font = `${heroWeight} ${fitted}px ${fontFamily}`;
      const hw = ctx.measureText(heroText).width;
      ctx.globalAlpha *= heroAlpha;
      const heroCy = centerY + fitted * 0.05;
      ctx.translate(cx * width, heroCy);
      ctx.scale(heroScale, heroScale);
      ctx.translate(-cx * width, -heroCy);
      drawToken(ctx, heroText, cx * width - hw / 2, heroCy, withUser(style, { fill: style.highlightColor || "#FACC15", stroke: "rgba(0,0,0,0.25)", strokeWidth: Math.max(1, fitted * 0.02), shadowColor: "rgba(0,0,0,0.55)", shadowBlur: fitted * 0.1, shadowOffsetY: Math.max(2, fitted * 0.04) }));
      ctx.restore();
    }

    if (bottomText) {
      ctx.save();
      ctx.font = `600 ${bottomPx}px ${fontFamily}`;
      const bw = ctx.measureText(bottomText).width;
      ctx.globalAlpha *= bottomAlpha;
      drawToken(ctx, bottomText, cx * width - bw / 2, centerY + heroPx * 0.72, withUser(style, { fill: "#FFFFFF", shadowColor: "rgba(0,0,0,0.5)", shadowBlur: bottomPx * 0.08, shadowOffsetY: 1, alpha: 1 }));
      ctx.restore();
    }

    ctx.restore();
    return null;
  }

  // Hero line: split cue into top context and hero (last 1-2 words).
  if (id === "hero-line") {
    const words = normalizedWords(cue, preset);
    const n = words.length;
    const heroCount = n >= 4 ? 2 : 1;
    const topText = words.slice(0, Math.max(0, n - heroCount)).join(" ");
    const heroText = words.slice(Math.max(0, n - heroCount)).join(" ");
    const topPx = Math.max(10, fontPxBase * 0.62);
    const heroPx = Math.max(12, fontPxBase * 1.45);
    const centerY = (style.box?.cy ?? (style.position === "top" ? 0.24 : style.position === "middle" ? 0.56 : 0.74)) * height;
    const elapsed = Math.max(0, timeSec - cue.start);
    const topAlpha = clamp01(elapsed / 0.18);
    const heroT = clamp01((elapsed - 0.08) / 0.18);
    const heroScale = 0.9 + 0.1 * easeOutCubic(heroT);
    const heroAlpha = heroT;
    if (style.background && style.background.type !== "none") {
      ctx.font = `800 ${heroPx}px ${fontFamily}`;
      const bw = Math.min(width * 0.86, ctx.measureText(heroText).width);
      ctx.font = `600 ${topPx}px ${fontFamily}`;
      const w = Math.max(bw, ctx.measureText(topText).width);
      drawCaptionBackground(ctx, style, { x: cx * width - w / 2, y: centerY - heroPx * 0.55 - topPx / 2, w, h: heroPx * 1.27 + topPx / 2 });
    }
    if (topText) {
      ctx.save();
      ctx.font = `600 ${topPx}px ${fontFamily}`;
      const tw = ctx.measureText(topText).width;
      ctx.globalAlpha *= topAlpha;
      drawToken(ctx, topText, cx * width - tw / 2, centerY - heroPx * 0.55, withUser(style, { fill: "#FFFFFF", shadowColor: "rgba(0,0,0,0.5)", shadowBlur: topPx * 0.08, shadowOffsetY: 1, alpha: 1 }));
      ctx.restore();
    }
    if (heroText) {
      ctx.save();
      const heroWeight = 800;
      const fitted = fitFontSize(ctx, heroText, heroWeight, fontFamily, width * 0.86, heroPx, Math.max(14, heroPx * 0.55));
      ctx.font = `${heroWeight} ${fitted}px ${fontFamily}`;
      const hw = ctx.measureText(heroText).width;
      ctx.globalAlpha *= heroAlpha;
      const heroCy = centerY + fitted * 0.22;
      ctx.translate(cx * width, heroCy);
      ctx.scale(heroScale, heroScale);
      ctx.translate(-cx * width, -heroCy);
      drawToken(ctx, heroText, cx * width - hw / 2, heroCy, withUser(style, { fill: "#FACC15", stroke: "rgba(0,0,0,0.25)", strokeWidth: Math.max(1, fitted * 0.02), shadowColor: "rgba(0,0,0,0.55)", shadowBlur: fitted * 0.1, shadowOffsetY: Math.max(2, fitted * 0.04) }));
      ctx.restore();
    }
    ctx.restore();
    return null;
  }

  // Terminal type: dark box, mint ">" prompt, typed chars, block cursor.
  if (id === "terminal-type") {
    const text = rawText.replace(/\s+/g, " ").trim();
    const monoFamily = fontFamily; // mono stack already includes Indic-capable fallback
    const termPx = Math.max(10, fontPxBase * 0.95);
    ctx.font = `500 ${termPx}px ${monoFamily}`;
    const prompt = "> ";
    const promptW = ctx.measureText(prompt).width;
    const contentMax = width * 0.78 - promptW;
    // wrap by characters for terminal look
    const chars = splitGraphemes(text);
    const linesText: string[] = [];
    let line = "";
    for (const ch of chars) {
      const next = line + ch;
      if (ctx.measureText(next).width > contentMax && line) { linesText.push(line); line = ch.trimStart(); }
      else line = next;
    }
    if (line) linesText.push(line);
    const visibleCount = Math.max(0, Math.floor((timeSec - cue.start) / 0.04));
    const totalChars = chars.length;
    const shown = Math.min(totalChars, visibleCount);
    // compute how many chars consumed by previous lines
    const lineHe = termPx * (indic ? 1.5 : 1.45);
    const boxH = linesText.length * lineHe + termPx * 0.9;
    const termBoxW = Math.min(width * 0.9, Math.max(...linesText.map((l) => ctx.measureText(l).width), 0) + promptW + termPx * 1.2);
    const termBoxX = cx * width - termBoxW / 2;
    const termBoxY = (style.box?.cy ?? (style.position === "top" ? 0.2 : style.position === "middle" ? 0.5 : 0.78)) * height - boxH / 2;
    ctx.save();
    if (style.background && style.background.type !== "none") {
      drawCaptionBackground(ctx, style, { x: termBoxX, y: termBoxY, w: termBoxW, h: boxH });
    } else {
      ctx.fillStyle = "rgba(24,24,27,0.85)";
      drawRoundedRect(ctx, termBoxX, termBoxY, termBoxW, boxH, termPx * 0.28);
      ctx.fill();
    }
    ctx.font = `500 ${termPx}px ${monoFamily}`;
    let consumed = 0;
    let cursorX = termBoxX + termPx * 0.6 + promptW;
    let cursorY = termBoxY + termPx * 0.55;
    for (let li = 0; li < linesText.length; li++) {
      const lt = linesText[li];
      const y = termBoxY + termPx * 0.55 + li * lineHe;
      // prompt
      ctx.fillStyle = "#34D399";
      ctx.fillText(prompt, termBoxX + termPx * 0.6, y);
      const lineChars = splitGraphemes(lt);
      const remaining = shown - consumed;
      const visibleInLine = Math.max(0, Math.min(lineChars.length, remaining));
      const visibleText = lineChars.slice(0, visibleInLine).join("");
      drawToken(ctx, visibleText, termBoxX + termPx * 0.6 + promptW, y, withUser(style, { fill: "#FFFFFF" }));
      if (shown >= consumed && shown <= consumed + lineChars.length) {
        cursorX = termBoxX + termPx * 0.6 + promptW + ctx.measureText(visibleText).width;
        cursorY = y;
      }
      consumed += lineChars.length;
      // account for skipped space when wrapping
      if (consumed < shown && chars[consumed] === " ") consumed += 1;
    }
    if (shown >= totalChars) {
      const last = linesText[linesText.length - 1] ?? "";
      cursorX = termBoxX + termPx * 0.6 + promptW + ctx.measureText(last).width;
      cursorY = termBoxY + termPx * 0.55 + (linesText.length - 1) * lineHe;
    }
    // block cursor
    const cursorOn = Math.floor(timeSec * 2) % 2 === 0 || shown < totalChars;
    if (cursorOn) {
      ctx.fillStyle = "#34D399";
      ctx.fillRect(cursorX + termPx * 0.08, cursorY - termPx * 0.45, Math.max(2, termPx * 0.45), termPx * 0.9);
    }
    ctx.restore();
    ctx.restore();
    return null;
  }

  // Generic word layout for remaining styles.
  const displayWords = layout.renderWords;
  // Serif Story: emphasis word is the longest word in the line (or one a user marks).
  // Re-measure with the actual emphasis font so layout matches rendering.
  if (id === "serif-story" && !indic) {
    ctx.save();
    for (const line of lines) {
      let longestIdx = 0;
      for (let j = 1; j < line.tokens.length; j++) {
        if (line.tokens[j].length > line.tokens[longestIdx].length) longestIdx = j;
      }
      ctx.font = `italic 600 ${Math.round(fontPxBase * 1.18)}px Georgia, "Times New Roman", ${fontFamily}`;
      line.widths[longestIdx] = ctx.measureText(line.tokens[longestIdx]).width;
      ctx.font = `${weight} ${fontPxBase}px ${fontFamily}`;
      // recompute total
      const spaceW = ctx.measureText(" ").width;
      line.total = line.widths.reduce((a, b) => a + b, 0) + spaceW * Math.max(0, line.tokens.length - 1);
    }
    ctx.restore();
  }
  if (lines.length === 0) { ctx.restore(); return null; }
  // anchorY/totalTextH come from shared layout (box-centered).
  const rects = collectWordRects(lines, cx * width, anchorY, lineHeight);
  const activeIndexRaw = style.wordHighlight ? findHighlightIndex(alignCueWords(cue), timeSec) : null;
  const activeIndex = activeIndexRaw ?? -1;
  const activeRect = activeIndex >= 0 ? getActiveRect(rects, activeIndex) : null;
  const prevRect = activeIndex >= 0 ? getPreviousRect(rects, activeIndex) : null;
  const sliding = activeRect && activeIndex >= 0 ? getSlidingRect(activeRect, prevRect, cue, activeIndex, timeSec) : null;
  const elapsed = Math.max(0, timeSec - cue.start);

  // cinema-line: thin, wide-letter-spaced (non-Indic only), white, soft shadow, gentle fade. Placeholder design.
  if (id === "cinema-line") {
    ctx.save();
    ctx.globalAlpha *= clamp01(elapsed / 0.35);
    ctx.font = `${preset.weight ?? 400} ${fontPxBase}px ${fontFamily}`;
    const cinemaLines = buildLines(ctx, displayWords, width * 0.9);
    const th = cinemaLines.length * lineHeight;
    const ay = style.position === "top" ? height * 0.12 + lineHeight / 2 : style.position === "middle" ? height * 0.5 - th / 2 + lineHeight / 2 : height - height * 0.12 - th / 2;
    if (style.background && style.background.type !== "none") {
      // Latin text is letter-spaced below, so allow for the extra width.
      const w = Math.min(width * 0.92, Math.max(...cinemaLines.map((l) => ctx.measureText(l.tokens.join(" ")).width + (indic ? 0 : l.tokens.join(" ").length * fontPxBase * 0.12))));
      drawCaptionBackground(ctx, style, { x: cx * width - w / 2, y: ay - lineHeight / 2, w, h: th });
    }
    cinemaLines.forEach((line, li) => {
      const y = ay + li * lineHeight;
      // Simulate wide letter spacing for non-Indic by drawing grapheme-by-grapheme.
      const lineText = line.tokens.join(" ");
      const centerX = cx * width;
      if (indic) {
        const tw = ctx.measureText(lineText).width;
        drawToken(ctx, lineText, centerX - tw / 2, y, withUser(style, { fill: "#FFFFFF", shadowColor: "rgba(0,0,0,0.45)", shadowBlur: Math.max(2, fontPxBase * 0.12), shadowOffsetY: 1 }));
      } else {
        const chars = splitGraphemes(lineText);
        const extra = Math.max(1, fontPxBase * 0.12);
        const baseW = chars.reduce((a, c) => a + ctx.measureText(c).width, 0);
        let x = centerX - (baseW + extra * Math.max(0, chars.length - 1)) / 2;
        chars.forEach((ch) => {
          drawToken(ctx, ch, x, y, withUser(style, { fill: "#FFFFFF", shadowColor: "rgba(0,0,0,0.45)", shadowBlur: Math.max(2, fontPxBase * 0.12), shadowOffsetY: 1 }));
          x += ctx.measureText(ch).width + extra;
        });
      }
    });
    ctx.restore();
    ctx.restore();
    return null;
  }

  // line-chips: each line as white rounded chip; last line text coral.
  if (id === "line-chips") {
    ctx.font = `${weight} ${fontPxBase}px ${fontFamily}`;
    const chipLines = lines;
    const th = chipLines.length * lineHeight;
    const ay = style.position === "top" ? height * 0.12 + lineHeight / 2 : style.position === "middle" ? height * 0.5 - th / 2 + lineHeight / 2 : height - height * 0.12 - th / 2;
    chipLines.forEach((line, li) => {
      const y = ay + li * lineHeight;
      const isLast = li === chipLines.length - 1;
      // Pop in per line
      const lineDelay = li * 0.08;
      const t = clamp01((elapsed - lineDelay) / 0.16);
      const sc = 0.92 + 0.08 * easeOutCubic(t);
      const alpha = t;
      const padX = fontPxBase * 0.45;
      const padY = fontPxBase * 0.22;
      const cx = width / 2;
      const bx = cx - line.total / 2 - padX;
      const by = y - lineHeight / 2 - padY * 0.2;
      const bw = line.total + padX * 2;
      const bh = lineHeight + padY * 0.2;
      ctx.save();
      ctx.globalAlpha *= alpha;
      ctx.translate(cx, y);
      ctx.scale(sc, sc);
      ctx.translate(-cx, -y);
      if (style.background && style.background.type !== "none") {
        drawCaptionBackground(ctx, style, { x: bx, y: by, w: bw, h: bh });
      } else {
        ctx.fillStyle = "#FFFFFF";
        drawRoundedRect(ctx, bx, by, bw, bh, fontPxBase * 0.28);
        ctx.fill();
      }
      ctx.font = `${weight} ${fontPxBase}px ${fontFamily}`;
      const lineText = line.tokens.join(" ");
      const tx = cx - line.total / 2;
      drawToken(ctx, lineText, tx, y, withUser(style, { fill: isLast ? "#F04E37" : "#111827" }));
      ctx.restore();
    });
    ctx.restore();
    return null;
  }

  if (style.background && style.background.type !== "none" && rects.length > 0) {
    const minX = Math.min(...rects.map(r => r.x));
    const maxX = Math.max(...rects.map(r => r.x + r.w));
    const minY = Math.min(...rects.map(r => r.y - r.h / 2));
    const maxY = Math.max(...rects.map(r => r.y + r.h / 2));
    drawCaptionBackground(ctx, style, { x: minX, y: minY, w: maxX - minX, h: maxY - minY });
  }
  // Festive Gold: text-only (no container).
  // Draw sliding background/shape for styles that need it.
  if (activeRect && sliding) {
    if (id === "punch-box") {
      const padX = fontPxBase * 0.22;
      const padY = fontPxBase * 0.16;
      ctx.save();
      ctx.fillStyle = "#F04E37";
      drawRoundedRect(ctx, sliding.x - padX, sliding.y - sliding.h / 2 + padY * 0.2, sliding.w + padX * 2, sliding.h - padY * 0.2, fontPxBase * 0.22);
      ctx.fill();
      ctx.restore();
    } else if (id === "underline-bar") {
      const barH = Math.max(3, fontPxBase * 0.14);
      const y = sliding.y + sliding.h * 0.34;
      ctx.save();
      ctx.fillStyle = "#F04E37";
      drawRoundedRect(ctx, sliding.x, y, sliding.w, barH, barH / 2);
      ctx.fill();
      ctx.restore();
    } else if (id === "wave-line") {
      const y = sliding.y + sliding.h * 0.38;
      drawWave(ctx, sliding.x, y, sliding.w, "#FACC15", Math.max(2.5, fontPxBase * 0.08));
    } else if (id === "ring-focus") {
      const ringP = activeIndex >= 0 ? clamp01((timeSec - getWordProgress(cue, activeIndex, timeSec).start) / 0.12) : 1;
      drawRing(ctx, sliding.x, sliding.y, sliding.w, sliding.h, "#34D399", ringP);
    } else if (id === "bracket-focus") {
      drawBrackets(ctx, sliding.x, sliding.y, sliding.w, sliding.h, "#38BDF8");
    } else if (id === "pill-pop") {
      const padX = fontPxBase * 0.28;
      const padY = fontPxBase * 0.16;
      const t = activeIndex >= 0 ? clamp01((timeSec - getWordProgress(cue, activeIndex, timeSec).start) / 0.12) : 1;
      const sc = 0.92 + 0.08 * easeOutCubic(t);
      ctx.save();
      ctx.translate(sliding.x + sliding.w / 2, sliding.y);
      ctx.scale(sc, sc);
      ctx.translate(-(sliding.x + sliding.w / 2), -sliding.y);
      ctx.fillStyle = "#FFFFFF";
      drawRoundedRect(ctx, sliding.x - padX, sliding.y - sliding.h / 2 + padY * 0.2, sliding.w + padX * 2, sliding.h - padY * 0.2, sliding.h * 0.45);
      ctx.fill();
      ctx.restore();
    }
  }
  // Per-token rendering.
  lines.forEach((line, lineIndex) => {
    const spaceW = line.tokens.length > 1 ? (line.total - line.widths.reduce((a, b) => a + b, 0)) / (line.tokens.length - 1) : 0;
    let x = cx * width - line.total / 2;
    const y = anchorY + lineIndex * lineHeight;
    const lineText = line.tokens.join(" ");
    const lineLetterSpacingPx = id === "tight-grotesk" ? tightGroteskLetterSpacingPx(fontPxBase, lineText) : 0;
    line.tokens.forEach((token, i) => {
      const ordinal = line.wordOrdinals[i];
      const isActive = style.wordHighlight && activeIndex === ordinal;
      const tokenW = line.widths[i];
      const wp = getWordProgress(cue, ordinal, timeSec);

      ctx.save();
      ctx.font = `${weight} ${fontPxBase}px ${fontFamily}`;
      ctx.lineJoin = "round";
      ctx.miterLimit = 2;

      // Default styling
      let fill: string | CanvasGradient = baseText;
      let stroke = "transparent";
      let strokeW = 0;
      let shadowColor = "transparent";
      let shadowBlur = 0;
      let shadowOffsetY = 0;
      let alpha = 1;
      let scale = 1;
      let offsetY = 0;
      let skewX = 0;

      if (id === "punch-box") {
        fill = isActive ? "#FFFFFF" : "#FFFFFF";
        shadowColor = "rgba(0,0,0,0.35)";
        shadowBlur = fontPxBase * 0.06;
        shadowOffsetY = Math.max(1, fontPxBase * 0.03);
      } else if (id === "mint-grow") {
        fill = isActive ? "#34D399" : "#FFFFFF";
        stroke = "#111111";
        strokeW = Math.max(2, fontPxBase * 0.06);
        shadowColor = "rgba(0,0,0,0.45)";
        shadowBlur = fontPxBase * 0.08;
        shadowOffsetY = Math.max(1, fontPxBase * 0.04);
        if (isActive) {
          const t = easeOutCubic(clamp01((timeSec - wp.start) / 0.12));
          scale = 1 + 0.12 * t;
        }
      } else if (id === "fat-drop") {
        stroke = "#18181B";
        strokeW = Math.max(4, fontPxBase * 0.16);
        shadowColor = "rgba(0,0,0,0.35)";
        shadowBlur = fontPxBase * 0.06;
        shadowOffsetY = Math.max(2, fontPxBase * 0.06);
        if (isActive) {
          const g = ctx.createLinearGradient(0, y - fontPxBase / 2, 0, y + fontPxBase / 2);
          g.addColorStop(0, "#F97316");
          g.addColorStop(1, "#FACC15");
          fill = g;
        } else {
          fill = "#FFFFFF";
        }
        // Heavy spring bounce drop-in per word as it becomes active/recent.
        const appearStart = wp.start;
        const local = (timeSec - appearStart) / 0.32;
        if (local >= 0 && local < 1) {
          // spring-ish: drop then overshoot
          const s = local;
          offsetY = (1 - easeOutCubic(Math.min(1, s * 1.4))) * -18 + Math.sin(s * Math.PI) * 4;
          scale = 0.9 + 0.12 * easeOutCubic(Math.min(1, s * 1.2)) - 0.02 * Math.sin(s * Math.PI * 1.2);
        }
      } else if (id === "sport-slant") {
        fill = isActive ? "#FACC15" : "#FFFFFF";
        stroke = "rgba(0,0,0,0.35)";
        strokeW = Math.max(1, fontPxBase * 0.02);
        shadowColor = "rgba(0,0,0,0.7)";
        shadowBlur = fontPxBase * 0.1;
        shadowOffsetY = Math.max(3, fontPxBase * 0.1);
        skewX = -0.176; // ~ -10deg
      } else if (id === "color-cycle") {
        fill = isActive ? colorCycle(ordinal) : "#FFFFFF";
        stroke = "#111111";
        strokeW = Math.max(3, fontPxBase * 0.12);
        shadowColor = "rgba(0,0,0,0.25)";
        shadowBlur = fontPxBase * 0.04;
        shadowOffsetY = Math.max(1, fontPxBase * 0.03);
      } else if (id === "hollow-fill") {
        if (isActive) {
          fill = "#EC4899";
          stroke = "rgba(0,0,0,0.35)";
          strokeW = Math.max(1.5, fontPxBase * 0.03);
          shadowColor = "rgba(0,0,0,0.55)";
          shadowBlur = fontPxBase * 0.1;
          shadowOffsetY = Math.max(2, fontPxBase * 0.05);
        } else {
          // Outline only: transparent fill, white stroke.
          fill = "rgba(0,0,0,0)";
          stroke = "#FFFFFF";
          strokeW = Math.max(2, fontPxBase * 0.055);
        }
      } else if (id === "ring-focus") {
        fill = "#FFFFFF";
        shadowColor = "rgba(0,0,0,0.35)";
        shadowBlur = fontPxBase * 0.06;
        shadowOffsetY = Math.max(1, fontPxBase * 0.03);
      } else if (id === "bracket-focus") {
        fill = isActive ? "#FFFFFF" : "#9CA3AF";
        shadowColor = "rgba(0,0,0,0.25)";
        shadowBlur = fontPxBase * 0.04;
      } else if (id === "wave-line" || id === "underline-bar") {
        fill = "#FFFFFF";
        shadowColor = "rgba(0,0,0,0.35)";
        shadowBlur = fontPxBase * 0.06;
        shadowOffsetY = Math.max(1, fontPxBase * 0.03);
      } else if (id === "pill-pop") {
        fill = isActive ? "#111827" : "#FFFFFF";
        shadowColor = isActive ? "transparent" : "rgba(0,0,0,0.35)";
        shadowBlur = isActive ? 0 : fontPxBase * 0.06;
        shadowOffsetY = isActive ? 0 : Math.max(1, fontPxBase * 0.03);
      } else if (id === "soft-focus") {
        // Each word fades in from blur(4px) to sharp in sequence.
        const start = wp.start;
        const p = clamp01((timeSec - start) / 0.22);
        alpha = 0.35 + 0.65 * p;
        shadowColor = "rgba(0,0,0,0.45)";
        // Approximate blur-to-sharp by drawing soft shadow and reducing as it sharpens.
        shadowBlur = (1 - p) * 4 + fontPxBase * 0.04;
        shadowOffsetY = Math.max(1, fontPxBase * 0.02);
        fill = "rgba(255,255,255,0.92)";
      } else if (id === "aurora-word") {
        fill = "#FFFFFF";
        shadowColor = "rgba(0,0,0,0.3)";
        shadowBlur = fontPxBase * 0.06;
        shadowOffsetY = Math.max(1, fontPxBase * 0.03);
        if (isActive) {
          const g = ctx.createLinearGradient(x, y - fontPxBase / 2, x + tokenW, y + fontPxBase / 2);
          // purple-pink-amber gradient with subtle shimmer sweep
          const shift = (Math.sin(timeSec * 4) + 1) / 2 * 0.15;
          g.addColorStop(clamp01(0 + shift), "#8B5CF6");
          g.addColorStop(clamp01(0.5 + shift * 0.5), "#EC4899");
          g.addColorStop(1, "#F59E0B");
          fill = g;
        }
      } else if (id === "serif-story") {
        // Emphasis word is the longest word in the line (or one a user marks).
        const lineTokens = line.tokens;
        let longestIdx = 0;
        for (let j = 1; j < lineTokens.length; j++) if (lineTokens[j].length > lineTokens[longestIdx].length) longestIdx = j;
        const isEmphasis = i === longestIdx;
        if (isEmphasis && !indic) {
          ctx.font = `italic 600 ${Math.round(fontPxBase * 1.18)}px Georgia, "Times New Roman", ${fontFamily}`;
        } else {
          ctx.font = `${weight} ${fontPxBase}px ${fontFamily}`;
        }
        fill = "#FFFFFF";
        shadowColor = "rgba(0,0,0,0.35)";
        shadowBlur = fontPxBase * 0.05;
        shadowOffsetY = Math.max(1, fontPxBase * 0.02);
        // Fade and rise in.
        const start = cue.start + (ordinal * 0.04);
        const p = clamp01((timeSec - start) / 0.2);
        alpha = p;
        offsetY = (1 - easeOutCubic(p)) * 8;
      } else if ((id as string) === "festive-gold") {
        const g = ctx.createLinearGradient(x, y - fontPxBase / 2, x, y + fontPxBase / 2);
        g.addColorStop(0, "#DEC298");
        g.addColorStop(0.52, "#C4A478");
        g.addColorStop(1, "#A88961");
        fill = isActive ? (style.highlightColor || "#D91E26") : g;
        stroke = isActive ? "transparent" : "rgba(255,235,205,0.10)";
        strokeW = isActive ? 0 : Math.max(0.5, fontPxBase * 0.015);
        shadowColor = "rgba(0,0,0,0.35)";
        shadowBlur = Math.max(2, fontPxBase * 0.06);
        shadowOffsetY = Math.max(1, fontPxBase * 0.04);
      } else if (id === "glow-word") {
        fill = "#FFFFFF";
        if (isActive) {
          const pulse = 0.75 + 0.25 * (0.5 + 0.5 * Math.sin(timeSec * 8));
          shadowColor = `rgba(255,255,255,${0.8 * pulse})`;
          shadowBlur = fontPxBase * 0.45 * pulse + fontPxBase * 0.15;
          shadowOffsetY = 0;
        } else {
          shadowColor = "rgba(0,0,0,0.25)";
          shadowBlur = fontPxBase * 0.04;
          shadowOffsetY = 1;
        }
      } else if (id === "tight-grotesk") {
        // Tight Grotesk: plain static style. All words identical (#FFFFFF, full opacity), no animation/highlight/shadow treatment.
        // wordHighlight/highlightColor are intentionally ignored for this style (kept in settings).
        fill = "#FFFFFF";
        stroke = "transparent";
        strokeW = 0;
        shadowColor = "transparent";
        shadowBlur = 0;
        shadowOffsetY = 0;
      }


      const activeColor = style.highlightColor || preset.highlightColor || "#FFD166";
      // Word-by-word reveal
      if (style.animation === "typewriter" && timeSec < wp.start) {
        alpha = 0;
      }
      // User color overrides
      if (style.textColor && !(isActive && style.wordHighlight)) {
        fill = style.textColor;
      }
      if (isActive && style.wordHighlight) {
        if (id === "hollow-fill") { fill = activeColor; stroke = style.outlineColor || activeColor; }
        else if (id === "pill-pop") { fill = "#111827"; }
        else if ((id as string) === "punch-box" || (id as string) === "one-word" || (id as string) === "bracket-focus" || (id as string) === "wave-line" || (id as string) === "underline-bar" || (id as string) === "ring-focus" || (id as string) === "glow-word" || (id as string) === "serif-story" || (id as string) === "cinema-line" || (id as string) === "tight-grotesk") { fill = style.textColor || baseText; }
        else { fill = activeColor; }
      } else if (style.textColor) {
        // keep non-active text color override; some presets set special inactive colors
        if (id === "hollow-fill") { stroke = style.outlineColor || style.textColor; }
      }
      if (typeof style.outlineWidth === "number") {
        strokeW = style.outlineWidth;
        if (style.outlineWidth > 0) stroke = style.outlineColor ?? (stroke === "transparent" ? "rgba(0,0,0,0.85)" : stroke);
        else stroke = "transparent";
      } else if (style.outlineColor) {
        stroke = style.outlineColor;
        if (strokeW === 0) strokeW = Math.max(1.5, fontPxBase * 0.05);
      }
      if (typeof style.shadowBlur === "number") {
        shadowBlur = style.shadowBlur;
        shadowColor = style.shadowColor ?? (shadowBlur > 0 ? "rgba(0,0,0,0.6)" : "transparent");
        shadowOffsetY = style.shadowOffsetY ?? 0;
      } else if (style.shadowColor) {
        shadowColor = style.shadowColor;
      }
      if (style.animation === "neon-glow" && isActive) {
        shadowColor = style.highlightColor || preset.highlightColor || "#7df9ff";
        shadowBlur = Math.max(shadowBlur, fontPxBase * 0.45);
        shadowOffsetY = 0;
      }
      if (style.animation === "word-highlight" && isActive) {
        const t = clamp01((timeSec - wp.start) / 0.12);
        scale = Math.max(scale, 1 + 0.08 * Math.sin(Math.min(1, t) * Math.PI));
      }
      if (style.animation === "text-3d") {
        shadowColor = style.shadowColor ?? "rgba(0,0,0,0.55)";
        shadowBlur = Math.max(shadowBlur, fontPxBase * 0.06);
        shadowOffsetY = Math.max(shadowOffsetY, fontPxBase * 0.08);
      }
      const cx = x + tokenW / 2;
      const cy = y;
      ctx.translate(cx, cy + offsetY);
      if (skewX) ctx.transform(1, 0, skewX, 1, 0, 0);
      if (scale !== 1) ctx.scale(scale, scale);
      ctx.translate(-cx, -cy);

      // For soft-focus blur simulation, draw a faint blurred pass first.
      if (id === "soft-focus") {
        const p = clamp01((timeSec - wp.start) / 0.22);
        if (p < 1) {
          ctx.save();
          ctx.globalAlpha *= alpha * 0.25;
          ctx.filter = `blur(${((1 - p) * 4).toFixed(2)}px)`;
          ctx.fillStyle = fill;
          ctx.fillText(token, x, y);
          ctx.filter = "none";
          ctx.restore();
        }
      }

      // Special: hollow-fill inactive uses stroke-only.
      if (id === "hollow-fill" && !isActive) {
        ctx.save();
        ctx.globalAlpha *= alpha;
        ctx.lineWidth = strokeW;
        ctx.strokeStyle = stroke;
        ctx.strokeText(token, x, y);
        ctx.restore();
      } else {
        if (id === "tight-grotesk" && lineLetterSpacingPx !== 0) {
          // Guard for browsers without ctx.letterSpacing: fall back to manual character spacing.
          const anyCtx = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
          const prevLetterSpacing = anyCtx.letterSpacing;
          if ("letterSpacing" in ctx) {
            anyCtx.letterSpacing = `${lineLetterSpacingPx}px`;
            drawToken(ctx, token, x, y, { fill, stroke, strokeWidth: strokeW, shadowColor, shadowBlur, shadowOffsetY, alpha });
            anyCtx.letterSpacing = prevLetterSpacing ?? "0px";
          } else {
            // Manual spacing fallback.
            const chars = Array.from(token);
            let cxp = x;
            chars.forEach((ch) => {
              drawToken(ctx, ch, cxp, y, { fill, stroke, strokeWidth: strokeW, shadowColor, shadowBlur, shadowOffsetY, alpha });
              cxp += (ctx as CanvasRenderingContext2D).measureText(ch).width + lineLetterSpacingPx;
            });
          }
        } else {
          // Reset letterSpacing so it does not leak into other styles.
          const anyCtx = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
          if ("letterSpacing" in ctx && anyCtx.letterSpacing && anyCtx.letterSpacing !== "0px") anyCtx.letterSpacing = "0px";
          drawToken(ctx, token, x, y, { fill, stroke, strokeWidth: strokeW, shadowColor, shadowBlur, shadowOffsetY, alpha });
        }
      }

      // Glow-word: add an extra glow pass for active word.
      if (id === "glow-word" && isActive) {
        const pulse = 0.75 + 0.25 * (0.5 + 0.5 * Math.sin(timeSec * 8));
        ctx.save();
        ctx.globalAlpha *= alpha * 0.9;
        ctx.shadowColor = `rgba(255,255,255,${0.9 * pulse})`;
        ctx.shadowBlur = fontPxBase * 0.45;
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText(token, x, y);
        ctx.restore();
      }

      ctx.restore();
      x += tokenW + (i < line.tokens.length - 1 ? spaceW : 0);
    });
  });

  ctx.restore();
  const maxLineW = lines.reduce((m, l) => Math.max(m, l.total), 0);
  const padX = fontPxBase * 0.4;
  const padY = fontPxBase * 0.25;
  return {
    x: cx * width - maxLineW / 2 - padX,
    y: anchorY - lineHeight / 2 - padY,
    w: maxLineW + padX * 2,
    h: totalTextH + padY * 2,
  };
}