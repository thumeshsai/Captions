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
  const preset = getCaptionStylePreset(options.captionStyle ?? "standard");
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
      fontSize: options.fontSize ?? 24,
      position,
      fontFamily,
      captionStyleId: options.captionStyle ?? "standard",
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
