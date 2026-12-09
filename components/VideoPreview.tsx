"use client";

import { useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type Ref, type RefObject } from "react";
import { Maximize, Minimize, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { CaptionOverlay } from "./CaptionOverlay";
import type { MediaSelection } from "@/lib/media/types";
import type { Cue } from "@/lib/subtitles/types";
import type { CaptionSettings } from "@/lib/timeline/types";
import styles from "./VideoPreview.module.css";

export type SubtitleCue = {
  id?: string;
  start: number;
  end: number;
  text: string;
};

export type SubtitleStyle = {
  backgroundColor?: string;
  color?: string;
  fontSize?: number | string;
  fontWeight?: number | string;
  borderRadius?: number | string;
  padding?: string;
  bottom?: string;
  maxWidth?: string;
  textAlign?: "left" | "center" | "right";
  lineHeight?: number | string;
};

export type VideoPreviewProps = {
  src?: string;
  poster?: string;
  ariaLabel?: string;
  subtitles?: SubtitleCue[];
  subtitleStyle?: SubtitleStyle;
  ref?: Ref<HTMLVideoElement>;
  selection?: MediaSelection;
  onRemove?: () => void;
  cues?: Cue[];
  captionSettings?: CaptionSettings;
  mediaRef?: RefObject<HTMLMediaElement | null>;
  onPlayStateChange?: (playing: boolean) => void;
  onTimeUpdate?: (timeSec: number) => void;
};

type VideoFrameElement = HTMLVideoElement & {
  requestVideoFrameCallback?: (callback: (now: number, metadata: { mediaTime?: number }) => void) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

const SPEEDS = [1, 1.25, 1.5, 2, 0.5, 0.75];

/* The normal (non-fullscreen) frame size the caption overlay was designed for. */
const BASE_FRAME_WIDTH = 180;
const BASE_FRAME_HEIGHT = 320;

function findActiveSubtitle(cues: SubtitleCue[], timeSec: number): SubtitleCue | null {
  for (let i = cues.length - 1; i >= 0; i--) {
    const cue = cues[i];
    if (timeSec >= cue.start && timeSec < cue.end) return cue;
  }
  return null;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function VideoPreview({
  src,
  poster,
  ariaLabel = "Video preview",
  subtitles,
  subtitleStyle,
  ref,
  selection,
  onRemove: _onRemove,
  cues,
  captionSettings,
  mediaRef,
  onPlayStateChange,
  onTimeUpdate,
}: VideoPreviewProps) {
  const internalVideoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const resolvedRef = (mediaRef as RefObject<HTMLVideoElement | null> | undefined) ?? internalVideoRef;

  useImperativeHandle(ref, () => resolvedRef.current as HTMLVideoElement, [resolvedRef]);

  const videoSrc = src ?? selection?.url ?? "";
  const isVideo = selection ? selection.kind === "video" : true;
  const hasEditorCaptions = Array.isArray(cues) && captionSettings != null;
  const genericSubtitles = subtitles ?? [];

  const [timeSec, setTimeSec] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [capScale, setCapScale] = useState(1);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    const el = resolvedRef.current;
    if (!el) return;

    const onPlay = () => { setIsPlaying(true); onPlayStateChange?.(true); };
    const onPause = () => { setIsPlaying(false); onPlayStateChange?.(false); };
    const onTime = () => { const t = el.currentTime; setTimeSec(t); onTimeUpdate?.(t); };
    const onEnded = () => { setIsPlaying(false); onPlayStateChange?.(false); };
    const onError = () => setLoadError("Could not load this video.");
    const onMeta = () => setDuration(Number.isFinite(el.duration) ? el.duration : 0);
    const onVolume = () => setMuted(el.muted || el.volume === 0);
    const onRate = () => setRate(el.playbackRate);

    el.addEventListener("play", onPlay);
    el.addEventListener("pause", onPause);
    el.addEventListener("timeupdate", onTime);
    el.addEventListener("ended", onEnded);
    el.addEventListener("error", onError);
    el.addEventListener("loadedmetadata", onMeta);
    el.addEventListener("durationchange", onMeta);
    el.addEventListener("volumechange", onVolume);
    el.addEventListener("ratechange", onRate);

    let frameHandle: number | null = null;
    let rafHandle: number | null = null;
    let cancelled = false;
    const video = el as VideoFrameElement;
    const hasFrameCallback = typeof video.requestVideoFrameCallback === "function";
    const subscribeFrames = () => {
      if (cancelled || !hasFrameCallback) return;
      frameHandle = video.requestVideoFrameCallback!((_now, meta) => {
        setTimeSec(typeof meta?.mediaTime === "number" ? meta.mediaTime : el.currentTime);
        subscribeFrames();
      });
    };
    subscribeFrames();
    const tick = () => {
      if (cancelled) return;
      setTimeSec(el.currentTime);
      rafHandle = el.paused || el.ended ? null : requestAnimationFrame(tick);
    };
    const startPolling = () => {
      if (hasFrameCallback || rafHandle !== null) return;
      rafHandle = requestAnimationFrame(tick);
    };
    el.addEventListener("play", startPolling);
    el.addEventListener("playing", startPolling);
    if (!el.paused) startPolling();

    setTimeSec(el.currentTime);
    onMeta();
    onVolume();
    onRate();

    return () => {
      cancelled = true;
      el.removeEventListener("play", onPlay);
      el.removeEventListener("pause", onPause);
      el.removeEventListener("timeupdate", onTime);
      el.removeEventListener("ended", onEnded);
      el.removeEventListener("error", onError);
      el.removeEventListener("loadedmetadata", onMeta);
      el.removeEventListener("durationchange", onMeta);
      el.removeEventListener("volumechange", onVolume);
      el.removeEventListener("ratechange", onRate);
      el.removeEventListener("play", startPolling);
      el.removeEventListener("playing", startPolling);
      if (frameHandle !== null && typeof video.cancelVideoFrameCallback === "function") {
        video.cancelVideoFrameCallback(frameHandle);
      }
      if (rafHandle !== null) cancelAnimationFrame(rafHandle);
    };
  }, [resolvedRef, videoSrc]);

  /* Keep the fullscreen icon in sync with the real browser state (covers Esc). */
  useEffect(() => {
    const syncFs = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen((document.fullscreenElement ?? doc.webkitFullscreenElement) === containerRef.current);
    };
    document.addEventListener("fullscreenchange", syncFs);
    document.addEventListener("webkitfullscreenchange", syncFs as EventListener);
    syncFs();
    return () => {
      document.removeEventListener("fullscreenchange", syncFs);
      document.removeEventListener("webkitfullscreenchange", syncFs as EventListener);
    };
  }, []);

  /* Esc also exits the iPhone fallback (fixed overlay), where the browser sends no fullscreen event. */
  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isNativeFullscreen()) setIsFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isFullscreen]);

  /* Scale the captions with the frame so they look the same in fullscreen. */
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const update = () => {
      if (frame.clientWidth > 0) setCapScale(frame.clientWidth / BASE_FRAME_WIDTH);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(frame);
    return () => ro.disconnect();
  }, []);

  function togglePlay() {
    const el = resolvedRef.current;
    if (!el) return;
    if (el.paused) void el.play().catch(() => undefined);
    else el.pause();
  }

  function toggleMute() {
    const el = resolvedRef.current;
    if (!el) return;
    el.muted = !el.muted;
  }

  function cycleSpeed() {
    const el = resolvedRef.current;
    if (!el) return;
    const next = SPEEDS[(SPEEDS.indexOf(el.playbackRate) + 1) % SPEEDS.length] ?? 1;
    el.playbackRate = next;
  }

  function seek(value: number) {
    const el = resolvedRef.current;
    if (!el) return;
    el.currentTime = value;
    setTimeSec(value);
  }

  async function toggleFullscreen() {
    const el = containerRef.current as (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void }) | null;
    if (!el) return;
    const doc = document as Document & { webkitExitFullscreen?: () => Promise<void> | void; webkitFullscreenElement?: Element | null };
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) {
        await doc.webkitExitFullscreen();
      } else if (isFullscreen) {
        setIsFullscreen(false); // leaving the iPhone fallback
      } else if (el.requestFullscreen) {
        await el.requestFullscreen(); // fullscreen the whole player: video + captions + controls
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
      } else {
        setIsFullscreen(true); // iPhone Safari fallback: fixed overlay
      }
    } catch {
      /* the browser refused fullscreen */
    }
  }

  const progress = duration > 0 ? Math.min(100, (timeSec / duration) * 100) : 0;

  const activeSubtitle = !hasEditorCaptions ? findActiveSubtitle(genericSubtitles, timeSec) : null;
  const subtitleBoxStyle: CSSProperties = {
    backgroundColor: subtitleStyle?.backgroundColor ?? "#ffffff",
    color: subtitleStyle?.color ?? "#111111",
    fontSize: subtitleStyle?.fontSize ?? "clamp(14px, 2.2vw, 24px)",
    fontWeight: subtitleStyle?.fontWeight ?? 800,
    borderRadius: subtitleStyle?.borderRadius ?? 10,
    padding: subtitleStyle?.padding ?? "8px 14px",
    maxWidth: subtitleStyle?.maxWidth ?? "86%",
    textAlign: subtitleStyle?.textAlign ?? "center",
    lineHeight: subtitleStyle?.lineHeight ?? 1.25,
  };

  return (
    <div
      className={`${styles.player} ${isFullscreen && !isNativeFullscreen() ? styles.fakeFs : ""}`}
      ref={containerRef}
    >
      <div className={styles.stage}>
        <div className={styles.frame} ref={frameRef}>
          {isVideo ? (
            <video
              ref={resolvedRef as RefObject<HTMLVideoElement>}
              className={styles.video}
              src={videoSrc}
              poster={poster}
              aria-label={ariaLabel}
              preload="metadata"
              playsInline
              onClick={togglePlay}
            />
          ) : (
            <div className={styles.audioStage}>
              <audio ref={resolvedRef as RefObject<HTMLAudioElement>} src={videoSrc} preload="metadata" />
              <span className={styles.audioLabel}>{selection?.file.name ?? "Audio"}</span>
            </div>
          )}

          {!isPlaying && isVideo && !loadError && (
            <button type="button" className={styles.centerPlay} onClick={togglePlay} aria-label="Play">
              <span className={styles.centerPlayInner}>
                <Play size={28} fill="currentColor" />
              </span>
            </button>
          )}

          {hasEditorCaptions ? (
            <div
              className={styles.captionScaler}
              style={{
                width: BASE_FRAME_WIDTH,
                height: BASE_FRAME_HEIGHT,
                transform: `scale(${capScale})`,
              }}
            >
              <CaptionOverlay
                cues={cues as Cue[]}
                timeSec={timeSec}
                settings={captionSettings as CaptionSettings}
              />
            </div>
          ) : activeSubtitle ? (
            <div className={styles.subtitleWrap} style={{ bottom: subtitleStyle?.bottom ?? "16%" }} aria-live="polite">
              <div className={styles.subtitle} style={subtitleBoxStyle}>{activeSubtitle.text}</div>
            </div>
          ) : null}

          {loadError && <div className={styles.error}>{loadError}</div>}
        </div>
      </div>

      <div className={styles.controlsBar}>
        <button
          type="button"
          className={styles.iconBtn}
          onClick={togglePlay}
          aria-label={isPlaying ? "Pause" : "Play"}
        >
          {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
        </button>
        <button
          type="button"
          className={styles.iconBtn}
          onClick={toggleMute}
          aria-label={muted ? "Unmute" : "Mute"}
        >
          {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
        <input
          type="range"
          className={styles.scrubber}
          min={0}
          max={duration || 0}
          step="any"
          value={Math.min(timeSec, duration || 0)}
          onChange={(e) => seek(Number(e.target.value))}
          style={{ "--progress": `${progress}%` } as CSSProperties}
          aria-label="Seek video"
          disabled={!duration}
        />
        <span className={styles.time}>
          {formatTime(timeSec)} / {formatTime(duration)}
        </span>
        <button
          type="button"
          className={styles.speedBtn}
          onClick={cycleSpeed}
          aria-label="Playback speed"
        >
          {rate}x
        </button>
        <button
          type="button"
          className={styles.iconBtn}
          onClick={() => void toggleFullscreen()}
          aria-label="Toggle full screen"
          title={isFullscreen ? "Exit full screen" : "Full screen"}
        >
          {isFullscreen ? <Minimize size={18} /> : <Maximize size={18} />}
        </button>
      </div>
    </div>
  );
}

/* True when the browser's real fullscreen is active (so the fixed-overlay fallback must not apply). */
function isNativeFullscreen(): boolean {
  if (typeof document === "undefined") return false;
  const doc = document as Document & { webkitFullscreenElement?: Element | null };
  return (document.fullscreenElement ?? doc.webkitFullscreenElement) != null;
}