"use client";

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  BookA,
  Maximize2,
  Minus,
  Pause,
  Play,
  Plus,
  Redo2,
  Scissors,
  Trash2,
  Undo2,
  Combine,
  Magnet,
  CircleHelp,
} from "lucide-react";
import type { Cue } from "@/lib/subtitles/types";
import styles from "./Timeline.module.css";

type TimelineProps = {
  cues: Cue[];
  activeCueId: string | null;
  currentTime: number;
  durationSec: number;
  waveformPeaks: number[];
  canUndo: boolean;
  canRedo: boolean;
  isPlaying?: boolean;
  mediaUrl?: string;

  onSelect: (id: string) => void;
  onEdit: (id: string, patch: Partial<Cue>) => void;
  onEditPreview?: (id: string, patch: Partial<Cue>) => void;
  onSplit: (id: string) => void;
  onSplitAtPlayhead: () => void;
  onMerge: (id: string) => void;
  onDelete: (id: string) => void;
  onNudge: (id: string, delta: number) => void;
  onMove: (id: string, direction: -1 | 1) => void;
  onUndo: () => void;
  onRedo: () => void;
  onSeek: (timeSec: number) => void;
  onAddCue: () => void;
  onPlayPause: () => void;
};

// Smaller lanes on short screens; updates on resize and rotation.
const SHORT_QUERY = "(max-height: 749px)";
function subscribeShort(onChange: () => void) {
  const mq = window.matchMedia(SHORT_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
function useLaneSizes() {
  const compact = useSyncExternalStore(subscribeShort, () => window.matchMedia(SHORT_QUERY).matches, () => false);
  return { laneH: compact ? 52 : 72, waveformH: compact ? 32 : 64 };
}
const RULER_H = 28;
// Lowest zoom used on first load, so captions stay readable ("Fit" still shows everything).
const MIN_INITIAL_ZOOM = 60;
// Widest canvas backing store that browsers draw reliably.
const MAX_CANVAS_PX = 16000;
const MIN_DUR = 0.2;

function formatClock(sec: number): string {
  const safe = Math.max(0, sec);
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  const cs = Math.floor((safe % 1) * 100);
  return `${m}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}
function formatDuration(sec: number): string {
  const safe = Math.max(0, sec);
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}
function formatRulerTime(sec: number): string {
  const safe = Math.max(0, sec);
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}
function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName?.toLowerCase();
  return tag === "input" || tag === "textarea" || tag === "select" || el.isContentEditable;
}
function snapTime(value: number, snap: boolean, step = 0.1): number {
  return snap ? Math.round(value / step) * step : value;
}

type LaneCue = Cue & { lane: number };
function assignLanes(cues: Cue[]): { items: LaneCue[]; laneCount: number } {
  const sorted = cues.slice().sort((a, b) => a.start - b.start || a.end - b.end);
  const laneEnds: number[] = [];
  const items: LaneCue[] = [];
  for (const cue of sorted) {
    let lane = 0;
    while (lane < laneEnds.length && cue.start < laneEnds[lane] - 0.001) lane++;
    if (lane === laneEnds.length) laneEnds.push(cue.end);
    else laneEnds[lane] = cue.end;
    items.push({ ...cue, lane });
  }
  return { items, laneCount: Math.max(1, laneEnds.length) };
}
function pickTickStep(pxPerSec: number): number {
  const targetPx = 72;
  for (const s of [1, 2, 5, 10, 15, 30, 60, 120, 300]) if (s * pxPerSec >= targetPx) return s;
  return 300;
}

type RulerProps = { duration: number; pxPerSec: number; width: number; onSeek: (t: number) => void };
const Ruler = memo(function Ruler({ duration, pxPerSec, width, onSeek }: RulerProps) {
  const step = pickTickStep(pxPerSec);
  const ticks: number[] = [];
  for (let t = 0; t <= duration + 0.0001; t += step) ticks.push(Math.round(t * 1000) / 1000);
  const seekFromEvent = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    onSeek(Math.max(0, Math.min(duration, x / pxPerSec)));
  };
  return (
    <div
      className={styles.ruler}
      style={{ width }}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); seekFromEvent(e); }}
      onPointerMove={(e) => { if (e.buttons !== 1) return; seekFromEvent(e); }}
      aria-label="Timeline ruler"
    >
      {ticks.map((t) => (
        <div key={t} className={styles.tick} style={{ left: t * pxPerSec }}>
          <span className={styles.tickLabel}>{formatRulerTime(t)}</span>
          <span className={styles.tickLine} />
        </div>
      ))}
    </div>
  );
});

type BlockProps = {
  cue: LaneCue;
  pxPerSec: number;
  selected: boolean;
  snapEnabled: boolean;
  prevEnd: number;
  nextStart: number;
  duration: number;
  onSelect: (id: string) => void;
  onSeek: (timeSec: number) => void;
  onEdit: (id: string, patch: Partial<Cue>) => void;
};
const CueBlock = memo(function CueBlock({ cue, pxPerSec, selected, snapEnabled, prevEnd, nextStart, duration, onSelect, onSeek, onEdit }: BlockProps) {
  const { laneH } = useLaneSizes();
  const [drag, setDrag] = useState<{ start: number; end: number } | null>(null);
  const start = drag?.start ?? cue.start;
  const end = drag?.end ?? cue.end;
  const left = start * pxPerSec;
  const width = Math.max(24, (end - start) * pxPerSec);
  const showTime = selected && width >= 72;

  const startDrag = (edge: "start" | "end") => (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    onSelect(cue.id);
    const startX = e.clientX;
    const origStart = cue.start;
    const origEnd = cue.end;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);

    const compute = (clientX: number) => {
      const dt = (clientX - startX) / pxPerSec;
      if (edge === "start") {
        let next = snapTime(origStart + dt, snapEnabled, 0.1);
        next = Math.max(0, prevEnd, Math.min(next, origEnd - MIN_DUR));
        return { start: next, end: origEnd };
      }
      let next = snapTime(origEnd + dt, snapEnabled, 0.1);
      next = Math.min(duration, nextStart, Math.max(next, origStart + MIN_DUR));
      return { start: origStart, end: next };
    };

    const onMove = (ev: PointerEvent) => { setDrag(compute(ev.clientX)); };
    const onUp = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      const final = compute(ev.clientX);
      setDrag(null);
      if (Math.abs(final.start - origStart) > 0.0005 || Math.abs(final.end - origEnd) > 0.0005) {
        onEdit(cue.id, final); // single undo-history commit on pointer-up
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  return (
    <div
      className={`${styles.cueBlock} ${selected ? styles.cueBlockSelected : ""}`}
      style={{ left, width, top: 8 + cue.lane * laneH, height: laneH - 16 }}
      title={`${cue.text}\n${start.toFixed(2)}s - ${end.toFixed(2)}s`}
      onPointerDown={(e) => { e.stopPropagation(); onSelect(cue.id); }}
      onDoubleClick={(e) => { e.stopPropagation(); onSeek(start); }}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      onKeyDown={(e) => { if (e.key === "Enter") onSelect(cue.id); }}
    >
      {selected && <div className={`${styles.trimHandle} ${styles.trimHandleLeft}`} onPointerDown={startDrag("start")} aria-label="Trim start" />}
      <div className={styles.cueBlockInner}>
        <span className={styles.cueBlockText}>{cue.text || "Empty caption"}</span>
        {showTime && <span className={styles.cueBlockTime}>{formatRulerTime(start)}</span>}
      </div>
      {selected && <div className={`${styles.trimHandle} ${styles.trimHandleRight}`} onPointerDown={startDrag("end")} aria-label="Trim end" />}
    </div>
  );
});

type BlocksLayerProps = {
  lanes: LaneCue[];
  laneCount: number;
  pxPerSec: number;
  width: number;
  selectedId: string | null;
  snapEnabled: boolean;
  duration: number;
  onSelect: (id: string) => void;
  onSeek: (timeSec: number) => void;
  onEdit: (id: string, patch: Partial<Cue>) => void;
};
const BlocksLayer = memo(function BlocksLayer({ lanes, laneCount, pxPerSec, width, selectedId, snapEnabled, duration, onSelect, onSeek, onEdit }: BlocksLayerProps) {
  const { laneH } = useLaneSizes();
  const ordered = useMemo(() => lanes.slice().sort((a, b) => a.start - b.start || a.end - b.end), [lanes]);
  return (
    <div className={styles.track} style={{ width, height: laneCount * laneH }} onPointerDown={(e) => { if ((e.target as HTMLElement).closest('[role="button"]')) return; /* allow ruler/seek via parent */ }}>
      {ordered.map((cue, idx) => (
        <CueBlock
          key={cue.id}
          cue={cue}
          pxPerSec={pxPerSec}
          selected={cue.id === selectedId}
          snapEnabled={snapEnabled}
          prevEnd={ordered[idx - 1]?.end ?? 0}
          nextStart={ordered[idx + 1]?.start ?? duration}
          duration={duration}
          onSelect={onSelect}
          onSeek={onSeek}
          onEdit={onEdit}
        />
      ))}
      {lanes.length === 0 && <div className={styles.emptyTrackHint}>Click &quot;Text&quot; to add a caption</div>}
    </div>
  );
});

type WaveformProps = {
  mediaUrl?: string;
  width: number;
  duration: number;
  currentTime: number;
  fallbackPeaks: number[];
};
const Waveform = memo(function Waveform({ mediaUrl, width, duration, currentTime, fallbackPeaks }: WaveformProps) {
  const { waveformH } = useLaneSizes();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [peaks, setPeaks] = useState<{ min: number; max: number }[] | null>(null);
  const [loading, setLoading] = useState(false);
  const cacheRef = useRef<{ url: string; data: { min: number; max: number }[]; width: number } | null>(null);
  const decodeRef = useRef<{ url: string; channel: Float32Array } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const w = Math.max(1, Math.floor(width));

    const buildFallback = () => {
      if (!fallbackPeaks || fallbackPeaks.length === 0) return null;
      const data: { min: number; max: number }[] = [];
      for (let x = 0; x < w; x++) {
        const i0 = Math.floor((x / w) * fallbackPeaks.length);
        const i1 = Math.max(i0 + 1, Math.floor(((x + 1) / w) * fallbackPeaks.length));
        let mn = 0, mx = 0;
        for (let i = i0; i < i1 && i < fallbackPeaks.length; i++) { const v = Math.abs(fallbackPeaks[i]); mn = Math.min(mn, -v); mx = Math.max(mx, v); }
        data.push({ min: mn, max: mx });
      }
      return data;
    };

    const fallback = buildFallback();
    if (cacheRef.current && cacheRef.current.url === (mediaUrl ?? "") && cacheRef.current.width === w) {
      setPeaks(cacheRef.current.data);
      return;
    }
    if (fallback) {
      setPeaks(fallback);
    }

    async function run() {
      if (!mediaUrl) {
        if (!cancelled) setPeaks(fallback);
        return;
      }
      try {
        setLoading(true);
        let decoded = decodeRef.current;
        if (!decoded || decoded.url !== mediaUrl) {
          const res = await fetch(mediaUrl);
          const buf = await res.arrayBuffer();
          const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          const audioCtx = new Ctx();
          try {
            const audio = await audioCtx.decodeAudioData(buf.slice(0));
            decoded = { url: mediaUrl, channel: audio.getChannelData(0).slice(0) };
            decodeRef.current = decoded;
          } finally {
            await audioCtx.close().catch(() => undefined);
          }
        }
        if (cancelled || !decoded) return;
        const channel = decoded.channel;
        const total = channel.length;
        const data: { min: number; max: number }[] = new Array(w);
        for (let x = 0; x < w; x++) {
          const startPx = Math.floor((x / w) * total);
          const endPx = Math.max(startPx + 1, Math.floor(((x + 1) / w) * total));
          let mn = 1, mx = -1;
          const step = Math.max(1, Math.floor((endPx - startPx) / 200));
          for (let i = startPx; i < endPx; i += step) { const v = channel[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
          if (mn === 1 && mx === -1) { mn = 0; mx = 0; }
          data[x] = { min: mn, max: mx };
        }
        if (!cancelled) { cacheRef.current = { url: mediaUrl, data, width: w }; setPeaks(data); }
      } catch {
        if (!cancelled) setPeaks((prev) => prev && prev.length > 0 ? prev : fallback);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    run();
    return () => { cancelled = true; };
  }, [mediaUrl, width, fallbackPeaks]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = Math.max(1, Math.floor(width));
    const h = waveformH;
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_CANVAS_PX / w);
    const bw = Math.floor(w * dpr);
    const bh = Math.floor(h * dpr);
    if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; canvas.style.width = `${w}px`; canvas.style.height = `${h}px`; }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#12110f";
    ctx.fillRect(0, 0, w, h);
    if (!peaks || peaks.length === 0) {
      ctx.fillStyle = "rgba(242,184,75,0.18)";
      ctx.fillRect(0, h / 2 - 1, w, 2);
      ctx.restore();
      return;
    }
    const playX = Math.max(0, Math.min(w, (currentTime / Math.max(duration, 0.001)) * w));
    const mid = h / 2;
    for (let x = 0; x < w; x++) {
      const p = peaks[x] ?? { min: 0, max: 0 };
      const top = mid - Math.max(1, p.max * (mid - 4));
      const bot = mid - Math.min(-1, p.min * (mid - 4));
      ctx.fillStyle = x <= playX ? "#f2b84b" : "rgba(242,184,75,0.40)";
      ctx.fillRect(x, top, 1, Math.max(1, bot - top));
    }
    ctx.restore();
  }, [peaks, width, currentTime, duration, waveformH]);

  return (
    <div className={styles.waveform} style={{ width, height: waveformH }}>
      <canvas ref={canvasRef} className={styles.waveformCanvas} />
      {loading && <div className={styles.waveformLoading}>Loading waveform…</div>}
    </div>
  );
});

const Playhead = memo(function Playhead({ left, height }: { left: number; height: number }) {
  return (
    <div className={styles.playhead} style={{ transform: `translateX(${left}px)`, height }} aria-hidden="true">
      <span className={styles.playheadHead} />
      <span className={styles.playheadLine} />
    </div>
  );
});

export function Timeline(props: TimelineProps) {
  const [zoom, setZoom] = useState(80);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [snap, setSnap] = useState(true);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [viewportW, setViewportW] = useState(800);
  const zoomRef = useRef(zoom);
  const zoomAnchorRef = useRef<{ time: number; clientX: number } | null>(null);
  const lastZoomRef = useRef(zoom);
  const manualScrollUntilRef = useRef(0);
  const programmaticScrollRef = useRef(false);

  const duration = Math.max(props.durationSec, props.cues[props.cues.length - 1]?.end ?? 0, 1);
  const pxPerSec = zoom;
  const width = Math.max(viewportW, Math.ceil(duration * pxPerSec));
  const selected = props.cues.find((c) => c.id === props.activeCueId) ?? null;
  const playheadX = Math.max(0, Math.min(width, props.currentTime * pxPerSec));
  const { items: lanes, laneCount } = useMemo(() => assignLanes(props.cues), [props.cues]);
  const { laneH, waveformH } = useLaneSizes();
  const contentH = RULER_H + laneCount * laneH + waveformH;

  useEffect(() => { zoomRef.current = zoom; }, [zoom]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setViewportW(el.clientWidth || 800));
    ro.observe(el);
    setViewportW(el.clientWidth || 800);
    return () => ro.disconnect();
  }, []);

  const didFitRef = useRef(false);
  useEffect(() => {
    if (didFitRef.current) return;
    if (!duration || !scrollRef.current) return;
    const vw = scrollRef.current.clientWidth || 800;
    setZoom(Math.max(MIN_INITIAL_ZOOM, Math.min(220, vw / Math.max(duration, 1))));
    didFitRef.current = true;
  }, [duration]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
      const key = event.key.toLowerCase();
      const meta = event.metaKey || event.ctrlKey;
      if (key === " " || event.code === "Space") { event.preventDefault(); props.onPlayPause(); return; }
      if (meta && key === "z" && !event.shiftKey) { event.preventDefault(); props.onUndo(); return; }
      if (meta && key === "z" && event.shiftKey) { event.preventDefault(); props.onRedo(); return; }
      if (!meta && key === "s") { event.preventDefault(); props.onSplitAtPlayhead(); return; }
      if (!meta && key === "m") { event.preventDefault(); if (selected) props.onMerge(selected.id); return; }
      if (!meta && (key === "delete" || key === "backspace")) { if (selected) { event.preventDefault(); props.onDelete(selected.id); } }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [props, selected]);

  // Auto-scroll to keep playhead visible while playing (paused while user manually scrolling).
  useEffect(() => {
    if (lastZoomRef.current !== pxPerSec) { lastZoomRef.current = pxPerSec; return; }
    if (!props.isPlaying) return;
    if (Date.now() < manualScrollUntilRef.current) return;
    const el = scrollRef.current;
    if (!el) return;
    const x = props.currentTime * pxPerSec;
    const left = el.scrollLeft;
    const right = left + el.clientWidth;
    if (x < left + 40 || x > right - 80) {
      programmaticScrollRef.current = true;
      el.scrollLeft = Math.max(0, x - 80);
      requestAnimationFrame(() => { programmaticScrollRef.current = false; });
    }
  }, [props.currentTime, props.isPlaying, pxPerSec]);

  // Zoom the timeline (not the browser page) on trackpad pinch / ctrl+wheel.
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      const root = rootRef.current;
      const scroller = scrollRef.current;
      if (!root || !scroller) return;
      const target = e.target;
      if (!(target instanceof Node) || !root.contains(target)) return;
      e.preventDefault();
      const rect = scroller.getBoundingClientRect();
      const cursorX = Math.min(Math.max(e.clientX - rect.left, 0), rect.width || 0);
      const currentZoom = zoomRef.current;
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 120 : e.deltaY;
      const factor = Math.min(1.6, Math.max(0.625, Math.exp(-delta * 0.01)));
      const next = Math.max(20, Math.min(220, currentZoom * factor));
      if (Math.abs(next - currentZoom) < 0.01) return;
      const timeAtCursor = (scroller.scrollLeft + cursorX) / currentZoom;
      zoomAnchorRef.current = { time: timeAtCursor, clientX: e.clientX };
      zoomRef.current = next;
      scroller.scrollLeft = timeAtCursor * next - cursorX;
      setZoom(next);
    };
    const onGesture = (e: Event) => {
      const root = rootRef.current;
      if (!root) return;
      const target = e.target;
      if (!(target instanceof Node) || !root.contains(target)) return;
      e.preventDefault();
    };
    window.addEventListener("wheel", onWheel, { passive: false, capture: true });
    document.addEventListener("gesturestart", onGesture as EventListener, { passive: false, capture: true } as AddEventListenerOptions);
    document.addEventListener("gesturechange", onGesture as EventListener, { passive: false, capture: true } as AddEventListenerOptions);
    document.addEventListener("gestureend", onGesture as EventListener, { passive: false, capture: true } as AddEventListenerOptions);
    return () => {
      window.removeEventListener("wheel", onWheel, { capture: true } as AddEventListenerOptions);
      document.removeEventListener("gesturestart", onGesture as EventListener, { capture: true } as AddEventListenerOptions);
      document.removeEventListener("gesturechange", onGesture as EventListener, { capture: true } as AddEventListenerOptions);
      document.removeEventListener("gestureend", onGesture as EventListener, { capture: true } as AddEventListenerOptions);
    };
  }, []);

  useLayoutEffect(() => {
    const anchor = zoomAnchorRef.current;
    const el = scrollRef.current;
    if (!anchor || !el) return;
    const rect = el.getBoundingClientRect();
    const cursorX = anchor.clientX - rect.left;
    el.scrollLeft = anchor.time * zoom - cursorX;
    zoomAnchorRef.current = null;
  }, [zoom]);

  const fit = () => {
    const vw = scrollRef.current?.clientWidth || 800;
    setZoom(Math.max(20, Math.min(220, vw / Math.max(duration, 1))));
  };

  const markManualScroll = () => {
    if (programmaticScrollRef.current) return;
    manualScrollUntilRef.current = Date.now() + 2000;
  };

  return (
    <div className={styles.timeline} ref={rootRef}>
      <div className={styles.toolbar}>
        <div className={styles.toolbarLeft}>
          <button type="button" className={styles.playBtn} onClick={props.onPlayPause} aria-label={props.isPlaying ? "Pause" : "Play"} title={props.isPlaying ? "Pause" : "Play"}>
            {props.isPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" style={{ marginLeft: 1 }} />}
          </button>
          <span className={styles.timeReadout} aria-label="Playback time">
            <span className={styles.timeCurrent}>{formatClock(props.currentTime)}</span>
            <span className={styles.timeSep}> / </span>
            <span className={styles.timeTotal}>{formatDuration(duration)}</span>
          </span>
          <span className={styles.sep} />
          <button type="button" className={styles.toolBtn} onClick={props.onAddCue} title="Add text"><Plus size={14} aria-hidden="true" /> <span className={styles.btnLabel}>Text</span></button>
          <button type="button" className={styles.toolBtn} onClick={props.onSplitAtPlayhead} disabled={!props.cues.length} title="Split (S)"><Scissors size={14} aria-hidden="true" /> <span className={styles.btnLabel}>Split</span></button>
          <button type="button" className={styles.toolBtn} onClick={() => selected && props.onMerge(selected.id)} disabled={!selected} title="Merge (M)"><Combine size={14} aria-hidden="true" /> <span className={styles.btnLabel}>Merge</span></button>
          <button type="button" className={styles.toolBtn} onClick={() => selected && props.onDelete(selected.id)} disabled={!selected} title="Delete (Del)"><Trash2 size={14} aria-hidden="true" /> <span className={styles.btnLabel}>Delete</span></button>
          <span className={styles.sep} />
          <button type="button" className={styles.iconBtn} onClick={props.onUndo} disabled={!props.canUndo} aria-label="Undo" title="Undo (Ctrl/Cmd+Z)"><Undo2 size={15} aria-hidden="true" /></button>
          <button type="button" className={styles.iconBtn} onClick={props.onRedo} disabled={!props.canRedo} aria-label="Redo" title="Redo (Ctrl/Cmd+Shift+Z)"><Redo2 size={15} aria-hidden="true" /></button>
          <span className={styles.sep} />
          <button type="button" className={styles.toolBtn} onClick={() => { /* dictionary placeholder - no-op */ }} title="Dictionary"><BookA size={14} aria-hidden="true" /> <span className={styles.btnLabel}>Dictionary</span></button>
        </div>
        <div className={styles.toolbarRight}>
          <div className={styles.zoomGroup}>
            <button type="button" className={styles.iconBtn} onClick={() => setZoom((z) => Math.max(20, z - 10))} aria-label="Zoom out" title="Zoom out"><Minus size={14} aria-hidden="true" /></button>
            <input type="range" className={styles.zoomSlider} min={20} max={220} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} aria-label="Timeline zoom" />
            <button type="button" className={styles.iconBtn} onClick={() => setZoom((z) => Math.min(220, z + 10))} aria-label="Zoom in" title="Zoom in"><Plus size={14} aria-hidden="true" /></button>
          </div>
          <button type="button" className={styles.iconBtn} onClick={fit} aria-label="Fit timeline" title="Fit"><Maximize2 size={14} aria-hidden="true" /></button>
          <button type="button" className={styles.iconBtn + (snap ? " " + styles.iconBtnActive : "")} onClick={() => setSnap((v) => !v)} aria-pressed={snap} aria-label="Snap" title={snap ? "Snap: on" : "Snap: off"}><Magnet size={14} aria-hidden="true" /></button>
          <button type="button" className={styles.iconBtn} onClick={() => setShowShortcuts((v) => !v)} aria-pressed={showShortcuts} aria-label="Keyboard shortcuts" title="Shortcuts"><CircleHelp size={14} aria-hidden="true" /></button>
        </div>
      </div>

      {showShortcuts && (
        <div className={styles.shortcuts} role="note">
          <span><kbd>Space</kbd> Play/Pause</span>
          <span><kbd>S</kbd> Split</span>
          <span><kbd>M</kbd> Merge</span>
          <span><kbd>Del</kbd> Delete</span>
          <span><kbd>Ctrl/Cmd+Z</kbd> Undo</span>
          <span><kbd>Ctrl/Cmd+Shift+Z</kbd> Redo</span>
        </div>
      )}

      <div
        className={styles.scrollArea}
        ref={scrollRef}
        onScroll={markManualScroll}
        onWheel={markManualScroll}
        onTouchMove={markManualScroll}
        onPointerDown={(e) => { if (e.pointerType === "mouse" && e.button === 1) markManualScroll(); }}
      >
        <div className={styles.canvas} style={{ width, height: contentH }}>
          <Ruler duration={duration} pxPerSec={pxPerSec} width={width} onSeek={props.onSeek} />
          <BlocksLayer
            lanes={lanes}
            laneCount={laneCount}
            pxPerSec={pxPerSec}
            width={width}
            selectedId={props.activeCueId}
            snapEnabled={snap}
            duration={duration}
            onSelect={props.onSelect}
            onSeek={props.onSeek}
            onEdit={props.onEdit}
          />
          <Waveform mediaUrl={props.mediaUrl} width={width} duration={duration} currentTime={props.currentTime} fallbackPeaks={props.waveformPeaks} />
          <Playhead left={playheadX} height={contentH} />
        </div>
      </div>
    </div>
  );
}