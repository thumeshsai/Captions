import type { Cue } from "./types";
import { getCaptionStylePreset } from "../timeline/types";
import { renderCaptionFrame } from "../render/renderCaptionFrame";

function hoursPart(totalSeconds: number): number {
  return Math.floor(totalSeconds / 3600);
}

function minutesPart(totalSeconds: number): number {
  return Math.floor((totalSeconds % 3600) / 60);
}

function secondsPart(totalSeconds: number): number {
  return Math.floor(totalSeconds % 60);
}

function millisPart(totalSeconds: number): number {
  // Round microseconds away before flooring to avoid IEEE-754 truncation (1.23 -> 229ms).
  return Math.floor(Math.round((totalSeconds % 1) * 1_000_000) / 1000);
}

function pad(value: number, size = 2): string {
  return String(Math.floor(value)).padStart(size, "0");
}

export function formatTimestamp(seconds: number, separator: "," | "." = ","): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  return `${pad(hoursPart(safe))}:${pad(minutesPart(safe))}:${pad(secondsPart(safe))}${separator}${pad(millisPart(safe), 3)}`;
}

function normalizeCueTimes(cues: Cue[]): Cue[] {
  const sorted = cues
    .filter((c) => (c.text || "").trim().length > 0)
    .slice()
    .sort((a, b) => a.start - b.start);
  const out: Cue[] = [];
  for (const cue of sorted) {
    const start = Math.max(0, cue.start);
    const end = Math.max(start + 0.001, cue.end);
    const prev = out[out.length - 1];
    if (prev && start < prev.end) {
      prev.end = Math.max(prev.start + 0.001, start);
    }
    out.push({ ...cue, start, end });
  }
  return out;
}

export function cuesToSrt(cues: Cue[]): string {
  const items = normalizeCueTimes(cues);
  return items
    .map((cue, i) => {
      const text = cue.text.trim() || " ";
      return `${i + 1}\n${formatTimestamp(cue.start, ",")} --> ${formatTimestamp(cue.end, ",")}\n${text}`;
    })
    .join("\n\n");
}

function assColor(hex: string, alpha = "00"): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const rgb = m ? m[1] : "FFFFFF";
  const rr = rgb.slice(0, 2);
  const gg = rgb.slice(2, 4);
  const bb = rgb.slice(4, 6);
  // ASS uses &HAABBGGRR
  return `&H${alpha}${bb}${gg}${rr}`.toUpperCase();
}

function assTimestamp(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const cs = Math.floor(Math.round((safe % 1) * 1000) / 10); // centiseconds
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

type AssPresetMap = {
  primary: string;
  secondary: string;
  outline: string;
  back: string;
  bold: number;
  italic: number;
  underline: number;
  strikeOut: number;
  scaleX: number;
  scaleY: number;
  spacing: number;
  angle: number;
  borderStyle: number;
  outlineW: number;
  shadow: number;
  alignment: number;
  marginV: number;
};

function assStyleForPreset(styleId: string): { name: string; fontName: string; style: AssPresetMap; note: string } {
  // ASS fallback notes: gradients, glow, rings, brackets, blur, per-word animated boxes/shapes,
  // and typewriter reveal cannot be represented faithfully in static ASS styles.
  // We map to nearest colors/outline/bold/italic/skew/alignment.
  const base: AssPresetMap = {
    primary: assColor("#FFFFFF"), secondary: assColor("#FFFFFF"), outline: assColor("#000000"), back: assColor("#000000"),
    bold: -1, italic: 0, underline: 0, strikeOut: 0, scaleX: 100, scaleY: 100, spacing: 0, angle: 0,
    borderStyle: 1, outlineW: 2, shadow: 1, alignment: 2, marginV: 40,
  };
  const map: Record<string, { name: string; fontName?: string; style: Partial<AssPresetMap>; note: string }> = {
    "punch-box": { name: "PunchBox", style: { primary: assColor("#FFFFFF"), outline: assColor("#F04E37"), outlineW: 3, bold: -1 }, note: "Fallback: coral word box/slide approximated as coral outline." },
    "mint-grow": { name: "MintGrow", style: { primary: assColor("#FFFFFF"), secondary: assColor("#34D399"), outline: assColor("#111111"), outlineW: 2, bold: -1 }, note: "Fallback: active-word grow/color timing not represented; static mint secondary color." },
    "fat-drop": { name: "FatDrop", style: { primary: assColor("#FFFFFF"), outline: assColor("#18181B"), outlineW: 4, shadow: 2, bold: -1 }, note: "Fallback: gradient fill and bounce/drop animation not representable in ASS." },
    "sport-slant": { name: "SportSlant", style: { primary: assColor("#FFFFFF"), secondary: assColor("#FACC15"), outline: assColor("#111111"), outlineW: 2, shadow: 2, angle: 10, bold: -1 }, note: "Approximation: skew represented as angle/italic-like slant feel; per-word yellow timing not represented." },
    "color-cycle": { name: "ColorCycle", style: { primary: assColor("#FFFFFF"), secondary: assColor("#10B981"), outline: assColor("#111111"), outlineW: 3, bold: -1 }, note: "Fallback: 3-color per-word cycle not representable; static green secondary." },
    "hollow-fill": { name: "HollowFill", style: { primary: assColor("#FFFFFF"), outline: assColor("#EC4899"), outlineW: 2, bold: -1 }, note: "Fallback: hollow-to-fill per-word transition not representable in ASS." },
    "one-word": { name: "OneWord", style: { primary: assColor("#FFFFFF"), outline: assColor("#000000"), outlineW: 1, shadow: 1, bold: -1, alignment: 5, marginV: 0 }, note: "Fallback: one-word-at-a-time sequencing/punch-in not represented in static ASS." },
    "ring-focus": { name: "RingFocus", style: { primary: assColor("#FFFFFF"), secondary: assColor("#34D399"), outline: assColor("#000000"), outlineW: 1, shadow: 1, bold: -1 }, note: "Fallback: hand-drawn ring shape/draw animation not representable in ASS." },
    "bracket-focus": { name: "BracketFocus", style: { primary: assColor("#9CA3AF"), secondary: assColor("#FFFFFF"), outline: assColor("#000000"), outlineW: 1, shadow: 0, bold: -1 }, note: "Fallback: cyan corner brackets not representable in ASS." },
    "wave-line": { name: "WaveLine", style: { primary: assColor("#FFFFFF"), secondary: assColor("#FACC15"), outline: assColor("#000000"), outlineW: 1, shadow: 1, underline: -1, bold: -1 }, note: "Fallback: squiggly moving underline approximated as plain underline." },
    "underline-bar": { name: "UnderlineBar", style: { primary: assColor("#FFFFFF"), secondary: assColor("#F04E37"), outline: assColor("#000000"), outlineW: 1, shadow: 1, underline: -1, bold: -1 }, note: "Fallback: sliding coral bar approximated as plain underline." },
    "pill-pop": { name: "PillPop", style: { primary: assColor("#FFFFFF"), secondary: assColor("#111827"), outline: assColor("#FFFFFF"), outlineW: 3, shadow: 0, bold: -1 }, note: "Fallback: rounded pill background/pop not representable in ASS." },
    "soft-focus": { name: "SoftFocus", style: { primary: assColor("#FFFFFF"), outline: assColor("#000000"), outlineW: 0, shadow: 1, bold: 0 }, note: "Fallback: blur-to-sharp per-word animation not representable in ASS." },
    "aurora-word": { name: "AuroraWord", style: { primary: assColor("#FFFFFF"), secondary: assColor("#EC4899"), outline: assColor("#000000"), outlineW: 2, shadow: 1, bold: -1 }, note: "Fallback: gradient fill/shimmer not representable in ASS." },
    "serif-story": { name: "SerifStory", style: { primary: assColor("#FFFFFF"), outline: assColor("#000000"), outlineW: 0, shadow: 1, bold: 0, italic: 0 }, note: "Fallback: mixed sans/serif emphasis and rise animation not representable in static ASS." },
    "hero-line": { name: "HeroLine", style: { primary: assColor("#FACC15"), secondary: assColor("#FFFFFF"), outline: assColor("#000000"), outlineW: 2, shadow: 2, bold: -1, alignment: 2 }, note: "Fallback: two-tier layout/split timing approximated as single styled line." },
    "glow-word": { name: "GlowWord", style: { primary: assColor("#FFFFFF"), outline: assColor("#FFFFFF"), outlineW: 1, shadow: 2, bold: -1 }, note: "Fallback: soft pulsing glow not representable in ASS; white outline used." },
    "line-chips": { name: "LineChips", style: { primary: assColor("#111827"), secondary: assColor("#F04E37"), outline: assColor("#FFFFFF"), outlineW: 4, shadow: 0, bold: -1 }, note: "Fallback: rounded chip boxes and per-line pop not representable in ASS." },
    "terminal-type": { name: "TerminalType", style: { primary: assColor("#FFFFFF"), secondary: assColor("#34D399"), outline: assColor("#18181B"), outlineW: 3, shadow: 0, bold: 0 }, note: "Fallback: terminal box/prompt/cursor/typewriter timing not representable in static ASS; monospace font not enforced by style name." },
    "cinema-line": { name: "CinemaLine", style: { primary: assColor("#FFFFFF"), outline: assColor("#000000"), outlineW: 0, shadow: 1, bold: 0, spacing: 2 }, note: "Placeholder design; gentle fade not representable in static ASS." },
    "tight-grotesk": { name: "TightGrotesk", fontName: "Space Grotesk", style: { primary: assColor("#FFFFFF"), secondary: assColor("#FFFFFF"), outline: assColor("#000000"), outlineW: 0, shadow: 0, bold: 0, spacing: -4 }, note: "Plain static style (no shadow/\\fad/karaoke/per-word color overrides). Weight 600 not representable in ASS; using regular/bold-off (closest). Spacing is Latin-only approximation (Indic should be 0)." },
  };
  const picked = map[styleId] ?? { name: "PunchBox", fontName: "Arial", style: { primary: assColor("#FFFFFF"), outline: assColor("#F04E37"), outlineW: 3, bold: -1 }, note: "Fallback: default Punch Box mapping." };
  return { name: picked.name, fontName: picked.fontName ?? "Arial", style: { ...base, ...picked.style }, note: picked.note };
}

export function cuesToAss(cues: Cue[], styleId = "punch-box"): string {
  const items = normalizeCueTimes(cues);
  const preset = getCaptionStylePreset(styleId);
  const { name, fontName, style, note } = assStyleForPreset(preset.id);
  // Tight Grotesk: letter-spacing must be 0 for Indic scripts (negative spacing breaks conjuncts/marks).
  const hasIndic = items.some((c) => /[\u0900-\u097F\u0B80-\u0BFF\u0C00-\u0C7F\u0C80-\u0CFF\u0D00-\u0D7F]/.test(c.text || ""));
  const finalStyle = (preset.id === "tight-grotesk" && hasIndic) ? { ...style, spacing: 0 } : style;
  const header = [
    "[Script Info]",
    "ScriptType: v4.00+",
    "PlayResX: 1080",
    "PlayResY: 1920",
    "WrapStyle: 2",
    "ScaledBorderAndShadow: yes",
    `; Style mapping note: ${note}`,
    "",
    "[V4+ Styles]",
    "Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding",
    `Style: ${name},${fontName},58,${finalStyle.primary},${finalStyle.secondary},${finalStyle.outline},${finalStyle.back},${finalStyle.bold},${finalStyle.italic},${finalStyle.underline},${finalStyle.strikeOut},${finalStyle.scaleX},${finalStyle.scaleY},${finalStyle.spacing},${finalStyle.angle},${finalStyle.borderStyle},${finalStyle.outlineW},${finalStyle.shadow},${finalStyle.alignment},60,60,${finalStyle.marginV},1`,
    "",
    "[Events]",
    "Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text",
  ];
  const events = items.map((cue) => {
    const text = (cue.text || "").replace(/\r?\n/g, "\\N").trim() || " ";
    return `Dialogue: 0,${assTimestamp(cue.start)},${assTimestamp(cue.end)},${name},,0,0,0,,${text}`;
  });
  return [...header, ...events].join("\n");
}


export function transcriptFromCues(cues: Cue[]): string {
  return cues
    .map((cue) => cue.text.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean)
    .join(" ");
}

export function toDownloadBaseName(name: string): string {
  const withoutExtension = name.replace(/\.[^.]+$/, "");
  return (
    withoutExtension
      .replace(/[<>:"/\\|?*\u0000-\u001F]+/g, "-")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "subtitles"
  );
}

export function downloadCueFile(
  cues: Cue[],
  format: "srt",
  addBom = false,
  baseName = "subtitles",
): void {
  if (typeof document === "undefined") return;

  const content = cuesToSrt(cues);
  const prefix = addBom ? "\uFEFF" : "";
  const blob = new Blob([prefix + content], { type: "application/x-subrip;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${toDownloadBaseName(baseName)}.${format}`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyTranscript(cues: Cue[]): Promise<void> {
  const text = transcriptFromCues(cues);
  if (!text || typeof navigator === "undefined" || !navigator.clipboard) return;
  await navigator.clipboard.writeText(text);
}
function pickSupportedRecorderMime(): string {
  const candidates = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return "";
}

export type VideoExportOptions = {
  fontSize?: number;
  position?: "top" | "middle" | "bottom";
  box?: { cx: number; cy: number; scale: number };
  captionStyle?: string;
  highlightColor?: string;
  wordHighlight?: boolean;
  animation?: string;
  fontFamily?: string;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
};

function exportScale(width: number, height: number): { width: number; height: number } {
  const maxW = 1080;
  if (width <= maxW) return { width: Math.round(width), height: Math.round(height) };
  const scale = maxW / width;
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  return { width: w - (w % 2), height: h - (h % 2) };
}

async function downloadVideoWithCaptionsMediaRecorder(
  media: HTMLVideoElement,
  cues: Cue[],
  fileName: string,
  options: VideoExportOptions = {},
): Promise<void> {
  if (typeof document === "undefined") return;
  if (typeof MediaRecorder === "undefined") throw new Error("Video export is not supported in this browser.");

  const srcW = media.videoWidth || 1280;
  const srcH = media.videoHeight || 720;
  const { width, height } = exportScale(srcW, srcH);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not create canvas for video export.");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const fps = 30;
  const videoStream = canvas.captureStream(fps);
  const mediaWithCapture = media as unknown as HTMLMediaElement & { captureStream?: () => MediaStream };
  const audioStream = typeof mediaWithCapture.captureStream === "function" ? mediaWithCapture.captureStream() : null;
  const combinedStream = new MediaStream([
    ...videoStream.getVideoTracks(),
    ...(audioStream ? audioStream.getAudioTracks() : []),
  ]);

  const mimeType = pickSupportedRecorderMime();
  const chunks: Blob[] = [];
  const recorder = mimeType
    ? new MediaRecorder(combinedStream, { mimeType, videoBitsPerSecond: 8_000_000, audioBitsPerSecond: 256_000 })
    : new MediaRecorder(combinedStream, { videoBitsPerSecond: 8_000_000, audioBitsPerSecond: 256_000 });

  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) chunks.push(event.data);
  };

  const wasPaused = media.paused;
  const prevTime = media.currentTime;
  const prevMuted = media.muted;
  const preset = getCaptionStylePreset(options.captionStyle ?? "punch-box");
  const position = options.position ?? "bottom";
  const highlight = options.highlightColor ?? preset.highlightColor;
  const wordHighlight = options.wordHighlight ?? true;
  const animation = options.animation ?? preset.animation ?? "none";
  const fontFamily = options.fontFamily || "sans-serif";
  const activeCueAt = (t: number) => cues.find((c) => t >= c.start && t < c.end);

  const drawFrame = () => {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    try { ctx.drawImage(media, 0, 0, width, height); } catch {}

    const cue = activeCueAt(media.currentTime);
    renderCaptionFrame(ctx, cue ?? null, media.currentTime, {
      fontSize: options.fontSize ?? 28,
      position,
      box: options.box,
      fontFamily,
      captionStyleId: options.captionStyle ?? "punch-box",
      highlightColor: highlight,
      wordHighlight,
      animation,
    }, width, height);
  };

  const waitFor = (event: keyof HTMLMediaElementEventMap, timeoutMs = 5000) =>
    new Promise<void>((resolve) => {
      let done = false;
      const finish = () => { if (done) return; done = true; media.removeEventListener(event, onEvent); window.clearTimeout(timer); resolve(); };
      const onEvent = () => finish();
      const timer = window.setTimeout(finish, timeoutMs);
      media.addEventListener(event, onEvent, { once: true });
    });

  const restore = () => {
    media.pause();
    media.muted = prevMuted;
    try { media.currentTime = prevTime; } catch {}
  };

  try {
    media.pause();
    media.muted = false;
    if (Math.abs(media.currentTime) > 0.01) { media.currentTime = 0; await waitFor("seeked"); }

    await new Promise<void>((resolve, reject) => {
      let raf = 0;
      let interval = 0;
      let stopping = false;
      let settled = false;
      let cancelled = false;

      const finishResolve = () => { if (settled) return; settled = true; resolve(); };
      const finishReject = (err: Error) => { if (settled) return; settled = true; reject(err); };

      const stop = (isCancel = false) => {
        if (stopping) return;
        stopping = true;
        cancelled = cancelled || isCancel || !!options.signal?.aborted;
        window.clearInterval(interval);
        cancelAnimationFrame(raf);
        media.removeEventListener("ended", onEnded);
        drawFrame();
        // Request final data then stop, giving MediaRecorder time to flush.
        setTimeout(() => {
          try {
            if (recorder.state === "recording") {
              try { recorder.requestData(); } catch { /* ignore */ }
            }
          } catch { /* ignore */ }
          setTimeout(() => {
            try { if (recorder.state !== "inactive") recorder.stop(); } catch (e) { finishReject(e instanceof Error ? e : new Error("Failed to stop recorder.")); }
          }, 250);
        }, 150);
      };

      const onEnded = () => stop(false);
      media.addEventListener("ended", onEnded);

      const tick = () => {
        if (stopping) return;
        if (options.signal?.aborted) {
          cancelled = true;
          stop(true);
          finishReject(new Error("Export cancelled."));
          return;
        }
        drawFrame();
        const dur = Number.isFinite(media.duration) && media.duration > 0 ? media.duration : 0;
        const progress = dur > 0 ? Math.min(99, (media.currentTime / dur) * 100) : 0;
        options.onProgress?.(progress);
        raf = requestAnimationFrame(tick);
      };

      recorder.onerror = () => finishReject(new Error("Video export failed."));
      recorder.onstop = () => {
        if (cancelled || options.signal?.aborted) {
          finishResolve();
          return;
        }
        options.onProgress?.(100);
        const blob = new Blob(chunks, { type: recorder.mimeType || "video/webm" });
        const ext = (recorder.mimeType || "").includes("mp4") ? "mp4" : "webm";
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName.replace(/\.[^.]+$/, "") + `.captioned.${ext}`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        finishResolve();
      };

      recorder.start(250);
      void media.play().then(() => { drawFrame(); interval = window.setInterval(drawFrame, 1000 / fps); tick(); }).catch((cause) => finishReject(cause instanceof Error ? cause : new Error("Could not start video playback for export.")));
    });
  } finally {
    restore();
    if (!wasPaused) { /* leave paused to avoid surprise */ }
  }
}

export async function downloadVideoWithCaptions(
  media: HTMLVideoElement,
  cues: Cue[],
  fileName: string,
  options: VideoExportOptions = {},
): Promise<void> {
  await downloadVideoWithCaptionsMediaRecorder(media, cues, fileName, options);
}
