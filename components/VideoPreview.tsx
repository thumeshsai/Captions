"use client";

import { useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type Ref, type RefObject } from "react";
import { Maximize, Minimize, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { CaptionOverlay } from "./CaptionOverlay";
import type { MediaSelection } from "@/lib/media/types";
import type { Cue } from "@/lib/subtitles/types";
import { clampCaptionBox, type CaptionBox, type CaptionSettings } from "@/lib/timeline/types";
import type { CaptionBounds } from "@/lib/render/renderCaptionFrame";
import { getZoomScale } from "@/lib/effects/render";
import type { VideoEffect } from "@/lib/effects/types";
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
  selection?: MediaSelection | null;
  onRemove?: () => void;
  cues?: Cue[];
  captionSettings?: CaptionSettings;
  effects?: VideoEffect[];
  mediaRef?: RefObject<HTMLMediaElement | null>;
  onPlayStateChange?: (playing: boolean) => void;
  onTimeUpdate?: (timeSec: number) => void;
  onCaptionBoxChange?: (box: CaptionBox) => void;
  showControls?: boolean;
  onCaptionDoubleTap?: () => void;
};

type VideoFrameElement = HTMLVideoElement & {
  requestVideoFrameCallback?: (callback: (now: number, metadata: { mediaTime?: number }) => void) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

const SPEEDS = [1, 1.25, 1.5, 2, 0.5, 0.75];

/* The normal (non-fullscreen) frame size the caption overlay was designed for. */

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
  cues,
  captionSettings,
  effects,
  mediaRef,
  onPlayStateChange,
  onTimeUpdate,
  onCaptionBoxChange,
  showControls = true,
  onCaptionDoubleTap,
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

  const [loadError, setLoadError] = useState<string | null>(null);
  const [captionBounds, setCaptionBounds] = useState<CaptionBounds | null>(null);
  const [boxHovered, setBoxHovered] = useState(false);
  const [boxFocused, setBoxFocused] = useState(false);
  const [dragGuideX, setDragGuideX] = useState<number | null>(null);
  const dragRef = useRef<null | {
    kind: "move" | "nw" | "ne" | "sw" | "se";
    startClientX: number;
    startClientY: number;
    startBox: CaptionBox;
    startBounds: CaptionBounds | null;
  }>(null);
  const captionTapRef = useRef<{ time: number; x: number; y: number } | null>(null);

  useEffect(() => {
    const el = resolvedRef.current;
    if (!el) return;

    const onPlay = () => { setIsPlaying(true); onPlayStateChange?.(true); };
    const onPause = () => { setIsPlaying(false); onPlayStateChange?.(false); };
    const onTime = () => {
      const t = el.currentTime;
      setTimeSec((prev) => (Math.abs(prev - t) < 0.01 ? prev : t));
      onTimeUpdate?.(t);
    };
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
    const setTimeIfChanged = (next: number) => {
      setTimeSec((prev) => (Math.abs(prev - next) < 0.01 ? prev : next));
    };
    const stopFrameLoop = () => {
      if (frameHandle !== null && typeof video.cancelVideoFrameCallback === "function") {
        video.cancelVideoFrameCallback(frameHandle);
      }
      frameHandle = null;
    };
    const subscribeFrames = () => {
      if (cancelled || !hasFrameCallback || frameHandle !== null) return;
      frameHandle = video.requestVideoFrameCallback!((_now, meta) => {
        frameHandle = null;
        if (cancelled) return;
        setTimeIfChanged(typeof meta?.mediaTime === "number" ? meta.mediaTime : el.currentTime);
        if (!el.paused && !el.ended) subscribeFrames();
      });
    };
    const tick = () => {
      if (cancelled) return;
      setTimeIfChanged(el.currentTime);
      rafHandle = !el.paused && !el.ended ? requestAnimationFrame(tick) : null;
    };
    const startPolling = () => {
      if (cancelled) return;
      if (hasFrameCallback) {
        subscribeFrames();
        return;
      }
      if (rafHandle !== null) return;
      rafHandle = requestAnimationFrame(tick);
    };
    const stopPolling = () => {
      stopFrameLoop();
      if (rafHandle !== null) {
        cancelAnimationFrame(rafHandle);
        rafHandle = null;
      }
    };
    el.addEventListener("play", startPolling);
    el.addEventListener("playing", startPolling);
    el.addEventListener("pause", stopPolling);
    el.addEventListener("ended", stopPolling);
    if (!el.paused && !el.ended) startPolling();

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
      el.removeEventListener("pause", stopPolling);
      el.removeEventListener("ended", stopPolling);
      if (frameHandle !== null && typeof video.cancelVideoFrameCallback === "function") {
        video.cancelVideoFrameCallback(frameHandle);
      }
      if (rafHandle !== null) cancelAnimationFrame(rafHandle);
    };
  }, [resolvedRef, videoSrc, onPlayStateChange, onTimeUpdate]);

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
  const videoZoom = getZoomScale(timeSec, effects ?? []);
  const captionBox = captionSettings?.box ?? { cx: 0.5, cy: 0.78, scale: 1 };
  const boxVisible = Boolean(
    hasEditorCaptions && onCaptionBoxChange && captionBounds && (!isPlaying || boxHovered || boxFocused)
  );

  const updateCaptionBox = (next: CaptionBox) => onCaptionBoxChange?.(clampCaptionBox(next));

  const getFrameRect = () => frameRef.current?.getBoundingClientRect();

  const handleBoxPointerDown = (e: React.PointerEvent<HTMLElement>, kind: "move" | "nw" | "ne" | "sw" | "se") => {
    if (!onCaptionBoxChange) return;
    dragRef.current = { kind, startClientX: e.clientX, startClientY: e.clientY, startBox: captionBox, startBounds: captionBounds };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    e.preventDefault();
    e.stopPropagation();
  };

  const handleBoxPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    const rect = getFrameRect();
    if (!drag || !rect || !onCaptionBoxChange) return;
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (drag.kind === "move") {
      const next = { ...drag.startBox, cx: drag.startBox.cx + dx / rect.width, cy: drag.startBox.cy + dy / rect.height };
      const snap = 8 / Math.max(1, rect.width);
      if (Math.abs(next.cx - 0.5) < snap) { next.cx = 0.5; setDragGuideX(0.5); } else { setDragGuideX(null); }
      // clamp so whole box stays inside frame
      if (drag.startBounds) {
        const halfW = (drag.startBounds.w / rect.width) / 2;
        const halfH = (drag.startBounds.h / rect.height) / 2;
        next.cx = Math.min(1 - halfW, Math.max(halfW, next.cx));
        next.cy = Math.min(1 - halfH, Math.max(halfH, next.cy));
      } else {
        next.cx = Math.min(0.98, Math.max(0.02, next.cx));
        next.cy = Math.min(0.98, Math.max(0.02, next.cy));
      }
      updateCaptionBox(next);
    } else {
      // scale around center using diagonal distance from center
      const b = drag.startBounds;
      const centerX = rect.left + drag.startBox.cx * rect.width;
      const centerY = rect.top + drag.startBox.cy * rect.height;
      const startDist = Math.max(10, Math.hypot(drag.startClientX - centerX, drag.startClientY - centerY));
      const curDist = Math.max(10, Math.hypot(e.clientX - centerX, e.clientY - centerY));
      const nextScale = Math.min(3, Math.max(0.4, drag.startBox.scale * (curDist / startDist)));
      const next = { ...drag.startBox, scale: nextScale };
      // clamp so box stays inside frame (approx using start bounds scaled)
      if (b) {
        const factor = nextScale / Math.max(0.01, drag.startBox.scale);
        const halfW = ((b.w * factor) / rect.width) / 2;
        const halfH = ((b.h * factor) / rect.height) / 2;
        next.cx = Math.min(1 - halfW, Math.max(halfW, next.cx));
        next.cy = Math.min(1 - halfH, Math.max(halfH, next.cy));
      }
      setDragGuideX(null);
      updateCaptionBox(next);
    }
  };

  const handleBoxPointerUp = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (drag) {
      const moved = Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY);
      dragRef.current = null;
      setDragGuideX(null);
      try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId); } catch {}
      if (moved < 8 && onCaptionDoubleTap) {
        const now = Date.now();
        const last = captionTapRef.current;
        if (last && (now - last.time) < 320 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 20) {
          captionTapRef.current = null;
          onCaptionDoubleTap();
        } else {
          captionTapRef.current = { time: now, x: e.clientX, y: e.clientY };
        }
      }
    }
  };

  const handleBoxKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!onCaptionBoxChange) return;
    const step = e.shiftKey ? 0.05 : 0.01;
    const next = { ...captionBox };
    if (e.key === "ArrowLeft") { next.cx -= step; e.preventDefault(); }
    else if (e.key === "ArrowRight") { next.cx += step; e.preventDefault(); }
    else if (e.key === "ArrowUp") { next.cy -= step; e.preventDefault(); }
    else if (e.key === "ArrowDown") { next.cy += step; e.preventDefault(); }
    else if (e.key === "+" || e.key === "=") { next.scale = Math.min(3, next.scale + 0.05); e.preventDefault(); }
    else if (e.key === "-" || e.key === "_") { next.scale = Math.max(0.4, next.scale - 0.05); e.preventDefault(); }
    else if (e.key === "Escape") { (e.currentTarget as HTMLDivElement).blur(); return; }
    else return;
    updateCaptionBox(next);
  };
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
              style={{ transform: videoZoom !== 1 ? `scale(${videoZoom})` : undefined, transformOrigin: "center center" }}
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
            <CaptionOverlay
              cues={cues as Cue[]}
              timeSec={timeSec}
              settings={captionSettings as CaptionSettings}
              effects={effects}
              onBounds={setCaptionBounds}
            />
          ) : activeSubtitle ? (
            <div className={styles.subtitleWrap} style={{ bottom: subtitleStyle?.bottom ?? "16%" }} aria-live="polite">
              <div className={styles.subtitle} style={subtitleBoxStyle}>{activeSubtitle.text}</div>
            </div>
          ) : null}

          {hasEditorCaptions && onCaptionBoxChange && captionBounds && (
            <div
              className={styles.captionBoxLayer}
              onMouseEnter={() => setBoxHovered(true)}
              onMouseLeave={() => { if (!dragRef.current) setBoxHovered(false); }}
            >
              {boxVisible && dragGuideX !== null && <div className={styles.snapGuideV} style={{ left: `${dragGuideX * 100}%` }} />}
              <div
                className={`${styles.captionBox} ${boxVisible ? styles.captionBoxVisible : styles.captionBoxHidden}`}
                style={{ left: captionBounds.x, top: captionBounds.y, width: captionBounds.w, height: captionBounds.h }}
                tabIndex={0}
                role="group"
                aria-label="Caption position and size. Drag to move. Drag corners to resize. Arrow keys nudge."
                onPointerDown={(e) => handleBoxPointerDown(e, "move")}
                onPointerMove={handleBoxPointerMove}
                onPointerUp={handleBoxPointerUp}
                onPointerCancel={handleBoxPointerUp}
                onKeyDown={handleBoxKeyDown}
                onFocus={() => setBoxFocused(true)}
                onBlur={() => setBoxFocused(false)}
              >
                {(["nw","ne","sw","se"] as const).map((corner) => (
                  <button
                    key={corner}
                    type="button"
                    className={`${styles.captionHandle} ${styles[`handle_${corner}`] ?? ""}`}
                    aria-label={`Resize caption box ${corner}`}
                    onPointerDown={(e) => handleBoxPointerDown(e, corner)}
                    onPointerMove={handleBoxPointerMove}
                    onPointerUp={handleBoxPointerUp}
                    onPointerCancel={handleBoxPointerUp}
                  />
                ))}
              </div>
            </div>
          )}

          {loadError && <div className={styles.error}>{loadError}</div>}
        </div>
      </div>

      {showControls ? (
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
      ) : null}
    </div>
  );
}

/* True when the browser's real fullscreen is active (so the fixed-overlay fallback must not apply). */
function isNativeFullscreen(): boolean {
  if (typeof document === "undefined") return false;
  const doc = document as Document & { webkitFullscreenElement?: Element | null };
  return (document.fullscreenElement ?? doc.webkitFullscreenElement) != null;
}