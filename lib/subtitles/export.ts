import type { Cue } from "./types";
import { getCaptionStylePreset } from "@/lib/timeline/types";
import { alignCueWords, findHighlightIndex } from "./karaoke";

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

export function cuesToSrt(cues: Cue[]): string {
  return cues
    .map((cue, i) => {
      const text = cue.text.trim() || " ";
      return `${i + 1}\n${formatTimestamp(cue.start, ",")} --> ${formatTimestamp(cue.end, ",")}\n${text}`;
    })
    .join("\n\n");
}

export function cuesToVtt(cues: Cue[]): string {
  return `WEBVTT\n\n${cues
    .map((cue) => `${formatTimestamp(cue.start, ".")} --> ${formatTimestamp(cue.end, ".")}\n${cue.text.trim() || " "}`)
    .join("\n\n")}`;
}

function formatAssTimestamp(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const cs = Math.floor(Math.round((safe % 1) * 1000) / 10);
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

function escapeAssText(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/\{/g, "(").replace(/\}/g, ")").replace(/\n/g, "\\N");
}

export function cuesToAss(cues: Cue[]): string {
  const head = `[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding
Style: Cap,Arial,56,&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,1,0,0,0,100,100,0,0,1,2,1,2,40,40,140,1

[Events]
Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text`;
  const events = cues.map(
    (cue) =>
      `Dialogue: 0,${formatAssTimestamp(cue.start)},${formatAssTimestamp(cue.end)},Cap,,0,0,0,,${escapeAssText(cue.text.trim() || " ")}`,
  );
  return `${head}\n${events.join("\n")}`;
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
  format: "srt" | "vtt" | "ass",
  addBom = false,
  baseName = "subtitles",
): void {
  if (typeof document === "undefined") return;

  const content = format === "srt" ? cuesToSrt(cues) : format === "vtt" ? cuesToVtt(cues) : cuesToAss(cues);
  const prefix = addBom ? "\uFEFF" : "";
  const type =
    format === "srt" ? "application/x-subrip" : format === "vtt" ? "text/vtt" : "text/x-ssa";
  const blob = new Blob([prefix + content], { type: `${type};charset=utf-8` });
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

export async function downloadVideoWithCaptions(
  media: HTMLVideoElement,
  cues: Cue[],
  fileName: string,
  options?: {
    fontSize?: number;
    position?: "top" | "middle" | "bottom";
    captionStyle?: string;
    highlightColor?: string;
    fontFamily?: string;
    onProgress?: (percent: number) => void;
  },
): Promise<void> {
  if (typeof document === "undefined") return;
  if (typeof MediaRecorder === "undefined") throw new Error("Video export is not supported in this browser.");

  const width = media.videoWidth || 1280;
  const height = media.videoHeight || 720;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not create canvas for video export.");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const fps = 60;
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
    ? new MediaRecorder(combinedStream, { mimeType, videoBitsPerSecond: 16_000_000, audioBitsPerSecond: 320_000 })
    : new MediaRecorder(combinedStream, { videoBitsPerSecond: 16_000_000, audioBitsPerSecond: 320_000 });

  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) chunks.push(event.data);
  };

  const wasPaused = media.paused;
  const prevTime = media.currentTime;
  const prevMuted = media.muted;
  const preset = getCaptionStylePreset(options?.captionStyle ?? "standard");
  const fontSize = options?.fontSize ?? 42;
  const position = options?.position ?? "bottom";
  const highlight = options?.highlightColor ?? preset.highlightColor;
  const fontFamily = options?.fontFamily || "sans-serif";
  const activeCueAt = (t: number) => cues.find((c) => t >= c.start && t < c.end);

  const drawFrame = () => {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    try { ctx.drawImage(media, 0, 0, width, height); } catch {}

    const cue = activeCueAt(media.currentTime);
    if (!cue) return;
    const upper = !!preset.uppercase || preset.mode === "hormozi" || preset.mode === "mrbeast";
    const weight = preset.weight ?? (preset.mode === "hormozi" || preset.mode === "mrbeast" ? 800 : 600);
    ctx.font = `${weight} ${fontSize}px ${fontFamily}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";

    const words = alignCueWords(cue);
    const activeIndex = findHighlightIndex(words, media.currentTime);
    const tokens = (cue.text || "").split(/(\s+)/).filter(Boolean);
    const wordTokens = tokens.filter((t) => !/^\s+$/.test(t));
    const renderTokens = tokens.map((t) => (upper ? t.toUpperCase() : t));

    const lineHeight = fontSize * 1.35;
    let y = height - height * 0.1;
    if (position === "top") y = height * 0.12;
    if (position === "middle") y = height / 2;

    const spaceW = ctx.measureText(" ").width;
    const widths = renderTokens.map((t) => (/^\s+$/.test(t) ? spaceW : ctx.measureText(t).width));
    const totalW = widths.reduce((a, b) => a + b, 0);
    let x = width / 2 - totalW / 2;

    if (preset.mode === "boxed" || preset.captionBg) {
      const padX = fontSize * 0.6;
      const padY = fontSize * 0.35;
      ctx.fillStyle = preset.captionBg || "rgba(0,0,0,0.72)";
      ctx.fillRect(x - padX, y - lineHeight / 2 - padY, totalW + padX * 2, lineHeight + padY * 2);
    }

    let wordOrdinal = -1;
    renderTokens.forEach((token, i) => {
      const raw = tokens[i];
      const isSpace = /^\s+$/.test(raw);
      if (isSpace) { x += widths[i]; return; }
      wordOrdinal += 1;
      const isActive = activeIndex === wordOrdinal;

      ctx.save();
      ctx.lineJoin = "round";
      ctx.miterLimit = 2;

      const baseText = preset.textColor || "#FFFFFF";
      let fill: string | CanvasGradient = baseText;
      const stroke = preset.strokeColor || "rgba(0,0,0,0.9)";
      let strokeW = Math.max(4, fontSize * ((preset.mode === "hormozi" || preset.mode === "mrbeast") ? 0.16 : 0.12));
      let shadowColor = "transparent";
      let shadowBlur = 0;

      if (preset.mode === "neon" || preset.mode === "glow" || preset.mode === "gradient") {
        shadowColor = highlight;
        shadowBlur = fontSize * (preset.mode === "neon" ? 0.45 : 0.28);
      }

      if (isActive) {
        if (preset.mode === "karaoke" || (preset.mode as string) === "highlight-box" || preset.mode === "pill") {
          // draw box behind active word
          const padX = fontSize * 0.12;
          const padY = fontSize * 0.08;
          ctx.fillStyle = highlight;
          const radius = preset.mode === "pill" ? fontSize * 0.35 : fontSize * 0.1;
          const bx = x - padX, by = y - lineHeight / 2 + padY, bw = widths[i] + padX * 2, bh = lineHeight - padY * 2;
          ctx.beginPath();
          ctx.roundRect(bx, by, bw, bh, radius);
          ctx.fill();
          fill = preset.activeTextColor || "#111111";
          strokeW = 0;
        } else if (preset.mode === "mrbeast") {
          const padX = fontSize * 0.12;
          const padY = fontSize * 0.08;
          ctx.fillStyle = highlight;
          ctx.fillRect(x - padX, y - lineHeight / 2 + padY, widths[i] + padX * 2, lineHeight - padY * 2);
          fill = preset.activeTextColor || "#000000";
          strokeW = 0;
        } else {
          fill = preset.activeTextColor || highlight;
        }
      }

      if (preset.mode === "gradient") {
        const g = ctx.createLinearGradient(0, y - fontSize / 2, 0, y + fontSize / 2);
        g.addColorStop(0, preset.textColor || "#FDBA74");
        g.addColorStop(1, highlight);
        fill = g;
      }

      ctx.shadowColor = shadowColor;
      ctx.shadowBlur = shadowBlur;
      ctx.lineWidth = strokeW;
      ctx.strokeStyle = stroke;
      if (strokeW > 0 && preset.mode !== "gradient") ctx.strokeText(token, x, y);
      ctx.fillStyle = fill;
      ctx.fillText(token, x, y);
      ctx.restore();
      x += widths[i];
    });

    // suppress unused var lint
    void wordTokens;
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
      const cleanup = () => {
        cancelAnimationFrame(raf);
        window.clearInterval(interval);
        media.removeEventListener("ended", onEnded);
        media.removeEventListener("error", onError);
      };
      const stop = () => {
        if (stopping) return;
        stopping = true;
        cleanup();
        drawFrame();
        if (recorder.state !== "inactive") {
          try { recorder.requestData(); } catch {}
          window.setTimeout(() => {
            if (recorder.state !== "inactive") recorder.stop();
          }, 250);
        } else {
          resolve();
        }
      };
      const onEnded = () => stop();
      const onError = () => { cleanup(); if (recorder.state !== "inactive") recorder.stop(); reject(new Error("Media playback failed during export.")); };
      recorder.onstop = () => { cleanup(); options?.onProgress?.(100); resolve(); };
      recorder.onerror = () => { cleanup(); reject(new Error("Video export failed.")); };
      media.addEventListener("ended", onEnded);
      media.addEventListener("error", onError);
      const tick = () => {
        drawFrame();
        const duration = Number.isFinite(media.duration) && media.duration > 0 ? media.duration : 0;
        if (duration > 0) options?.onProgress?.(Math.min(99, (media.currentTime / duration) * 100));
        raf = requestAnimationFrame(tick);
      };
      recorder.start(250);
      drawFrame();
      // Fallback draw in case rAF is throttled (background tab/minimized)
      interval = window.setInterval(drawFrame, 1000 / fps);
      void media.play().then(() => tick()).catch((err) => { cleanup(); if (recorder.state !== "inactive") recorder.stop(); reject(err instanceof Error ? err : new Error("Could not start video export playback.")); });
    });
  } finally {
    restore();
    if (!wasPaused) { try { await media.play(); } catch {} }
  }

  if (!chunks.length) throw new Error("No video data was captured. Try again in a supported browser.");

  const blob = new Blob(chunks, { type: mimeType || recorder.mimeType || "video/webm" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  const ext = (mimeType || recorder.mimeType || "video/webm").includes("mp4") ? "mp4" : "webm";
  link.download = `${toDownloadBaseName(fileName)}.captions.${ext}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
