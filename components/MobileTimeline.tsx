"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import type { Cue } from "@/lib/subtitles/types";
import styles from "./MobileTimeline.module.css";

type Props = {
  mediaRef: React.RefObject<HTMLMediaElement | null>;
  cues: Cue[];
  duration: number;
  onSeek: (time: number) => void;
  onSelectCue: (id: string) => void;
  onEditCue: (id: string) => void;
  activeCueId?: string | null;
};

const MIN_PX_PER_SEC = 16;
const MAX_PX_PER_SEC = 160;
const DEFAULT_PX_PER_SEC = 56;
const TAP_SLOP = 8;

type DragState = {
  mode: "scrub" | "pending";
  pointerId: number;
  startX: number;
  startTime: number;
  lastX: number;
  lastT: number;
  velocity: number;
  didMove: boolean;
};

export function MobileTimeline({ mediaRef, cues, duration, onSeek, onSelectCue, onEditCue, activeCueId }: Props) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const momentumRef = useRef<number | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ startDist: number; startPx: number } | null>(null);
  const lastTimeRef = useRef(0);
  const pxPerSecRef = useRef(DEFAULT_PX_PER_SEC);
  const [pxPerSec, setPxPerSec] = useState(DEFAULT_PX_PER_SEC);
  const lastTapRef = useRef<{ time: number; cueId: string | null; x: number } | null>(null);

  const dur = Math.max(0, duration || 0, cues[cues.length - 1]?.end || 0);

  const clampTime = useCallback((t: number) => Math.max(0, Math.min(dur || 0, t)), [dur]);

  const setTrackX = useCallback((timeSec: number) => {
    const viewport = viewportRef.current;
    const track = trackRef.current;
    if (!viewport || !track) return;
    const center = viewport.clientWidth / 2;
    track.style.transform = `translateX(${center - timeSec * pxPerSecRef.current}px)`;
  }, []);

  useEffect(() => { pxPerSecRef.current = pxPerSec; setTrackX(lastTimeRef.current); }, [pxPerSec, setTrackX]);

  useEffect(() => {
    const t = mediaRef.current?.currentTime ?? 0;
    lastTimeRef.current = t;
    setTrackX(t);
  }, [dur, cues.length, mediaRef, setTrackX]);

  useEffect(() => {
    const tick = () => {
      const d = dragRef.current;
      if (!d || d.mode !== "scrub") {
        if (momentumRef.current == null) {
          const t = mediaRef.current?.currentTime ?? lastTimeRef.current;
          lastTimeRef.current = t;
          setTrackX(t);
        }
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);
    return () => { if (rafRef.current) window.cancelAnimationFrame(rafRef.current); rafRef.current = null; };
  }, [mediaRef, setTrackX]);

  const stopMomentum = () => {
    if (momentumRef.current != null) { window.cancelAnimationFrame(momentumRef.current); momentumRef.current = null; }
  };

  const pauseMedia = useCallback(() => {
    const media = mediaRef.current;
    if (media && !media.paused) { try { media.pause(); } catch {} }
  }, [mediaRef]);

  const seekTo = useCallback((time: number, pause = true) => {
    const next = clampTime(time);
    if (pause) pauseMedia();
    lastTimeRef.current = next;
    setTrackX(next);
    onSeek(next);
  }, [clampTime, onSeek, setTrackX, pauseMedia]);

  const findCueAtTime = (time: number) => cues.find((c) => time >= c.start && time < c.end) ?? null;

  const startMomentum = (velocityPxPerMs: number) => {
    stopMomentum();
    let v = velocityPxPerMs;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(32, now - last);
      last = now;
      const next = clampTime(lastTimeRef.current - (v * dt) / pxPerSecRef.current);
      lastTimeRef.current = next;
      setTrackX(next);
      onSeek(next);
      v *= 0.92;
      if (Math.abs(v) < 0.02 || next <= 0 || next >= dur) { momentumRef.current = null; return; }
      momentumRef.current = window.requestAnimationFrame(step);
    };
    if (Math.abs(v) > 0.05) momentumRef.current = window.requestAnimationFrame(step);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    stopMomentum();
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchRef.current = { startDist: dist, startPx: pxPerSecRef.current };
      dragRef.current = null;
      pauseMedia();
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    if (pointersRef.current.size > 2) return;
    dragRef.current = { mode: "pending", pointerId: e.pointerId, startX: e.clientX, startTime: lastTimeRef.current, lastX: e.clientX, lastT: performance.now(), velocity: 0, didMove: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointersRef.current.has(e.pointerId)) pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 2 && pinchRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const ratio = dist / Math.max(10, pinchRef.current.startDist);
      const nextPx = Math.min(MAX_PX_PER_SEC, Math.max(MIN_PX_PER_SEC, pinchRef.current.startPx * ratio));
      pxPerSecRef.current = nextPx;
      setPxPerSec(nextPx);
      return;
    }
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    if (d.mode === "pending") {
      if (Math.abs(dx) < TAP_SLOP) return;
      d.mode = "scrub";
      d.didMove = true;
      pauseMedia();
    }
    const now = performance.now();
    const dt = Math.max(1, now - d.lastT);
    d.velocity = (e.clientX - d.lastX) / dt;
    d.lastX = e.clientX;
    d.lastT = now;
    const next = clampTime(d.startTime - dx / pxPerSecRef.current);
    lastTimeRef.current = next;
    setTrackX(next);
    onSeek(next);
  };

  const finishPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    if (d.mode === "pending" && !d.didMove) {
      const viewport = viewportRef.current;
      if (viewport) {
        const rect = viewport.getBoundingClientRect();
        const center = rect.left + rect.width / 2;
        const deltaPx = e.clientX - center;
        const tappedTime = clampTime(lastTimeRef.current + deltaPx / pxPerSecRef.current);
        const cue = findCueAtTime(tappedTime);
        const now = Date.now();
        const lastTap = lastTapRef.current;
        if (cue && lastTap && lastTap.cueId === cue.id && (now - lastTap.time) < 320) {
          onSelectCue(cue.id);
          onEditCue(cue.id);
          lastTapRef.current = null;
        } else {
          seekTo(tappedTime, true);
          if (cue) onSelectCue(cue.id);
          lastTapRef.current = { time: now, cueId: cue?.id ?? null, x: e.clientX };
        }
      }
    } else if (d.mode === "scrub") {
      startMomentum(d.velocity);
    }
    dragRef.current = null;
  };

  const onPointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    if (dragRef.current?.pointerId === e.pointerId) dragRef.current = null;
  };

  const zoomBy = (factor: number) => {
    const next = Math.min(MAX_PX_PER_SEC, Math.max(MIN_PX_PER_SEC, Math.round(pxPerSecRef.current * factor)));
    pxPerSecRef.current = next;
    setPxPerSec(next);
  };

  const trackWidth = Math.max(dur * pxPerSec, 1);

  return (
    <div className={styles.wrap}>
      <div
        ref={viewportRef}
        className={styles.viewport}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishPointer}
        onPointerCancel={onPointerCancel}
      >
        <div ref={trackRef} className={styles.track} style={{ width: `${trackWidth}px` }}>
          {cues.map((cue) => {
            const left = cue.start * pxPerSec;
            const width = Math.max(4, (cue.end - cue.start) * pxPerSec);
            const active = cue.id === activeCueId;
            return (
              <div
                key={cue.id}
                className={`${styles.block} ${active ? styles.blockActive : ""}`}
                style={{ left: `${left}px`, width: `${width}px` }}
                title={cue.text}
              >
                <span className={styles.blockText}>{cue.text}</span>
              </div>
            );
          })}
        </div>
        <div className={styles.playhead} aria-hidden="true" />
      </div>
      <div className={styles.zoomControls} aria-label="Timeline zoom">
        <button type="button" className={styles.zoomBtn} aria-label="Zoom out timeline" onClick={() => zoomBy(0.8)}>
          <Minus size={14} />
        </button>
        <button type="button" className={styles.zoomBtn} aria-label="Zoom in timeline" onClick={() => zoomBy(1.25)}>
          <Plus size={14} />
        </button>
      </div>
    </div>
  );
}
