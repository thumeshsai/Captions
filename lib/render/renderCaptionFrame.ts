import { alignCueWords, findHighlightIndex } from "../subtitles/karaoke";
import type { Cue } from "../subtitles/types";
import { getCaptionStylePreset } from "../timeline/types";

export type RenderCaptionStyle = {
  fontSize: number; // UI setting (e.g. 24). Rendered as fontSize * 0.0022 * width.
  position: "top" | "middle" | "bottom";
  fontFamily: string; // resolved CSS font-family string
  captionStyleId: string;
  highlightColor: string;
  wordHighlight: boolean;
  animation: string;
};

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

export function measureCaptionLayout(
  ctx: CanvasRenderingContext2D,
  text: string,
  style: RenderCaptionStyle,
  width: number,
  height: number,
): CaptionLayout {
  const preset = getCaptionStylePreset(style.captionStyleId);
  const upper = !!preset.uppercase || preset.mode === "hormozi" || preset.mode === "mrbeast";
  const weight = preset.weight ?? (preset.mode === "hormozi" || preset.mode === "mrbeast" ? 800 : 600);
  const fontPx = Math.max(10, style.fontSize * 0.0022 * width);
  const indic = isIndicText(text);
  const lineHeightFactor = indic ? 1.45 : 1.4;
  const lineHeight = fontPx * lineHeightFactor;

  ctx.save();
  ctx.font = `${weight} ${fontPx}px ${style.fontFamily}`;

  const cueWords = segmentWords(text);
  const renderWords = (cueWords.length ? cueWords : text.split(/\s+/).filter(Boolean)).map((t) =>
    upper ? t.toUpperCase() : t,
  );
  const maxWidth = width * 0.84;
  const spaceW = ctx.measureText(" ").width;

  const lines: CaptionLayoutLine[] = [];
  let current: CaptionLayoutLine = { tokens: [], widths: [], total: 0, wordOrdinals: [] };
  renderWords.forEach((token, idx) => {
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
  ctx.restore();

  const totalTextH = Math.max(lineHeight, lines.length * lineHeight);
  let anchorY = height - height * 0.07 - totalTextH / 2;
  if (style.position === "top") anchorY = height * 0.07 + lineHeight / 2;
  if (style.position === "middle") {
    const mid = preset.mode === "hormozi" || preset.mode === "mrbeast" ? 0.56 : 0.5;
    anchorY = height * mid - totalTextH / 2 + lineHeight / 2;
  }

  return { lines, lineHeight, totalTextH, anchorY, maxWidth, fontPx };
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export function computeAnimation(
  animation: string,
  elapsedSec: number,
): { scale: number; alpha: number; offsetY: number; blurPx: number } {
  const t = clamp01(elapsedSec / 0.25);
  let scale = 1;
  let alpha = 1;
  let offsetY = 0;
  let blurPx = 0;
  switch (animation) {
    case "pop-in":
      scale = 0.8 + 0.2 * Math.min(1, t * 1.5);
      alpha = clamp01(t * 2);
      break;
    case "bounce":
      scale = t < 0.6 ? 0.96 + 0.08 * (t / 0.6) : 1.04 - 0.04 * ((t - 0.6) / 0.4);
      offsetY = t < 0.6 ? (1 - t / 0.6) * 18 : 0;
      break;
    case "fade":
      alpha = t;
      break;
    case "slide-up":
      offsetY = (1 - t) * 16;
      alpha = t;
      break;
    case "slide-down":
      offsetY = -(1 - t) * 16;
      alpha = t;
      break;
    case "scale-in":
      scale = 0.85 + 0.15 * t;
      alpha = t;
      break;
    case "blur-in":
      alpha = t;
      blurPx = (1 - t) * 8;
      break;
    case "elastic":
      // simple ease-out-back approximation
      scale = t < 1 ? 0.7 + 0.3 * (1 - Math.pow(1 - t, 3)) + 0.06 * Math.sin(t * Math.PI) : 1;
      alpha = clamp01(t * 2);
      break;
    case "typewriter":
      // reveal handled at token level; keep container visible
      alpha = 1;
      break;
    default:
      break;
  }
  return { scale, alpha, offsetY, blurPx };
}

export function renderCaptionFrame(
  ctx: CanvasRenderingContext2D,
  cue: Cue | null | undefined,
  timeSec: number,
  style: RenderCaptionStyle,
  width: number,
  height: number,
): void {
  if (!cue) return;
  const text = cue.text || "";
  if (!text.trim()) return;

  const preset = getCaptionStylePreset(style.captionStyleId);
  const upper = !!preset.uppercase || preset.mode === "hormozi" || preset.mode === "mrbeast";
  const weight = preset.weight ?? (preset.mode === "hormozi" || preset.mode === "mrbeast" ? 800 : 600);
  const fontPx = Math.max(10, style.fontSize * 0.0022 * width);
  const lineHeightFactor = isIndicText(text) ? 1.45 : 1.4;
  const lineHeight = fontPx * lineHeightFactor;

  ctx.save();
  ctx.font = `${weight} ${fontPx}px ${style.fontFamily}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";

  // layout (re-measure for safety; cheap)
  const maxWidth = width * 0.84;
  const spaceW = ctx.measureText(" ").width;
  const cueWords = segmentWords(text);
  const renderWords = (cueWords.length ? cueWords : text.split(/\s+/).filter(Boolean)).map((t) =>
    upper ? t.toUpperCase() : t,
  );
  const lines: CaptionLayoutLine[] = [];
  let current: CaptionLayoutLine = { tokens: [], widths: [], total: 0, wordOrdinals: [] };
  renderWords.forEach((token, idx) => {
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
  if (lines.length === 0) {
    ctx.restore();
    return;
  }

  const totalTextH = lines.length * lineHeight;
  let anchorY = height - height * 0.07 - totalTextH / 2;
  if (style.position === "top") anchorY = height * 0.07 + lineHeight / 2;
  if (style.position === "middle") {
    const mid = preset.mode === "hormozi" || preset.mode === "mrbeast" ? 0.56 : 0.5;
    anchorY = height * mid - totalTextH / 2 + lineHeight / 2;
  }

  const words = alignCueWords(cue);
  const activeIndex = style.wordHighlight ? findHighlightIndex(words, timeSec) : -1;
  const highlight = style.highlightColor || preset.highlightColor;

  // Background box
  if (preset.mode === "boxed" || preset.captionBg) {
    const maxLineW = Math.max(...lines.map((l) => l.total), 0);
    const padX = fontPx * 0.6;
    const padY = fontPx * 0.35;
    const boxX = width / 2 - maxLineW / 2 - padX;
    const boxY = anchorY - lineHeight / 2 - padY;
    const boxW = maxLineW + padX * 2;
    const boxH = totalTextH + padY * 2;
    const radius = preset.mode === "glass" ? 14 : 10;
    ctx.save();
    ctx.fillStyle = preset.captionBg || "rgba(0,0,0,0.72)";
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, radius);
    ctx.fill();
    if (preset.mode === "glass" || preset.id === "obsidian-frame") {
      ctx.strokeStyle = preset.id === "obsidian-frame" ? (preset.strokeColor || highlight) : "rgba(255,255,255,0.18)";
      ctx.lineWidth = preset.id === "obsidian-frame" ? 2 : 1;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Animation
  const animation = style.animation || preset.animation || "none";
  const anim = computeAnimation(animation, Math.max(0, timeSec - cue.start));
  ctx.save();
  ctx.globalAlpha = anim.alpha;
  const centerY = anchorY + (lines.length - 1) * lineHeight / 2;
  ctx.translate(width / 2, centerY + anim.offsetY);
  ctx.scale(anim.scale, anim.scale);
  ctx.translate(-width / 2, -centerY);

  const revealCount = animation === "typewriter"
    ? Math.max(0, Math.floor((timeSec - cue.start) / 0.06))
    : Number.POSITIVE_INFINITY;

  let globalWordOrdinal = 0;
  lines.forEach((line, lineIndex) => {
    let x = width / 2 - line.total / 2;
    const y = anchorY + lineIndex * lineHeight;
    line.tokens.forEach((token, i) => {
      const wordOrdinal = line.wordOrdinals[i];
      globalWordOrdinal = Math.max(globalWordOrdinal, wordOrdinal);
      const isActive = style.wordHighlight && activeIndex === wordOrdinal;
      const isRevealed = wordOrdinal <= revealCount;
      const tokenW = line.widths[i];

      ctx.save();
      ctx.lineJoin = "round";
      ctx.miterLimit = 2;
      if (animation === "typewriter" && !isRevealed) {
        ctx.globalAlpha = 0;
      }

      const baseText = preset.textColor || "#FFFFFF";
      let fill: string | CanvasGradient = baseText;
      const stroke = preset.strokeColor || "rgba(0,0,0,0.9)";
      let strokeW = Math.max(4, fontPx * ((preset.mode === "hormozi" || preset.mode === "mrbeast") ? 0.16 : 0.12));
      let shadowColor = "transparent";
      let shadowBlur = anim.blurPx;
      let shadowOffsetY = 0;

      if (preset.mode === "neon" || preset.mode === "glow" || preset.mode === "gradient" || preset.id === "neon-pop") {
        shadowColor = highlight;
        shadowBlur = Math.max(shadowBlur, fontPx * (preset.mode === "neon" || preset.id === "neon-pop" ? 0.45 : 0.28));
      }
      if (preset.mode === "hormozi" || preset.mode === "mrbeast") {
        shadowColor = "rgba(0,0,0,0.85)";
        shadowBlur = Math.max(shadowBlur, fontPx * 0.08);
        shadowOffsetY = Math.max(2, fontPx * 0.04);
      }

      // Preset-specific tweaks
      if (preset.id === "clean-outline") {
        strokeW = Math.max(3, fontPx * 0.08);
      }
      if (preset.id === "gradient-pop") {
        const g = ctx.createLinearGradient(0, y - fontPx / 2, 0, y + fontPx / 2);
        g.addColorStop(0, preset.textColor || "#FFFFFF");
        g.addColorStop(1, highlight);
        fill = g;
      }
      if (preset.mode === "gradient" && preset.id !== "gradient-pop") {
        const g = ctx.createLinearGradient(0, y - fontPx / 2, 0, y + fontPx / 2);
        g.addColorStop(0, preset.textColor || "#FDBA74");
        g.addColorStop(1, highlight);
        fill = g;
      }

      if (isActive) {
        if (preset.mode === "karaoke" || (preset.mode as string) === "highlight-box" || preset.mode === "pill") {
          const padX = fontPx * 0.12;
          const padY = fontPx * 0.08;
          ctx.fillStyle = highlight;
          const radius = preset.mode === "pill" ? fontPx * 0.35 : fontPx * 0.1;
          const bx = x - padX;
          const by = y - lineHeight / 2 + padY;
          const bw = tokenW + padX * 2;
          const bh = lineHeight - padY * 2;
          ctx.beginPath();
          ctx.roundRect(bx, by, bw, bh, radius);
          ctx.fill();
          fill = preset.activeTextColor || "#111111";
          strokeW = 0;
        } else if (preset.mode === "mrbeast") {
          const padX = fontPx * 0.12;
          const padY = fontPx * 0.08;
          ctx.fillStyle = highlight;
          ctx.fillRect(x - padX, y - lineHeight / 2 + padY, tokenW + padX * 2, lineHeight - padY * 2);
          fill = preset.activeTextColor || "#000000";
          strokeW = 0;
        } else {
          fill = preset.activeTextColor || highlight;
        }
      }

      ctx.shadowColor = shadowColor;
      ctx.shadowBlur = shadowBlur;
      ctx.shadowOffsetY = shadowOffsetY;
      ctx.lineWidth = strokeW;
      ctx.strokeStyle = stroke;
      // For gradient fill, stroke first then fill.
      if (strokeW > 0 && !(preset.mode === "gradient" && preset.id !== "gradient-pop")) {
        ctx.strokeText(token, x, y);
      } else if (strokeW > 0 && preset.id === "gradient-pop") {
        ctx.strokeText(token, x, y);
      }
      ctx.shadowColor = "transparent"; // avoid double-shadowing fill
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      // reapply shadow for fill on neon/glow
      if (preset.mode === "neon" || preset.mode === "glow" || preset.id === "neon-pop") {
        ctx.shadowColor = shadowColor;
        ctx.shadowBlur = Math.max(anim.blurPx, fontPx * (preset.mode === "neon" || preset.id === "neon-pop" ? 0.45 : 0.28));
      }
      ctx.fillStyle = fill;
      ctx.fillText(token, x, y);
      ctx.restore();
      x += tokenW + (i < line.tokens.length - 1 ? spaceW : 0);
    });
  });

  ctx.restore();
  ctx.restore();
}
