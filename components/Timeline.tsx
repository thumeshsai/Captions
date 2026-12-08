"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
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

  onSelect: (id: string) => void;
  onEdit: (id: string, patch: Partial<Cue>) => void;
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

const RULER_H = 22;
const CAPTION_TRACK_H = 72;
const WAVEFORM_H = 64;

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

function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName?.toLowerCase();
  return tag === "input" || tag === "textarea" || tag === "select" || el.isContentEditable;
}

type CueBlocksProps = {
  cues: Cue[];
  activeCueId: string | null;
  pxPerSec: number;
  onSelect: (id: string) => void;
  onSeek: (timeSec: number) => void;
};

const CueBlocks = memo(function CueBlocks({ cues, activeCueId, pxPerSec, onSelect, onSeek }: CueBlocksProps) {
  return (
    <>
      {cues.map((cue) => {
        const left = cue.start * pxPerSec;
        const blockWidth = Math.max(28, (cue.end - cue.start) * pxPerSec);
        const selectedBlock = cue.id === activeCueId;
        const tiny = blockWidth < 34;
        return (
          <button
            key={cue.id}
            type="button"
            className={`${styles.cueBlock} ${selectedBlock ? styles.cueBlockSelected : ""}`}
            style={{ left, width: blockWidth }}
            title={`${cue.text}\n${cue.start.toFixed(2)}s - ${cue.end.toFixed(2)}s (${(cue.end - cue.start).toFixed(2)}s)`}
            aria-pressed={selectedBlock}
            onClick={(e) => { e.stopPropagation(); onSelect(cue.id); }}
            onDoubleClick={(e) => { e.stopPropagation(); onSeek(cue.start); }}
          >
            {!tiny && <span className={styles.cueBlockText}>{cue.text || "Empty caption"}</span>}
          </button>
        );
      })}
    </>
  );
});

export function Timeline(props: TimelineProps) {
  const [zoom, setZoom] = useState(80);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [snap, setSnap] = useState(true);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [viewportW, setViewportW] = useState(800);

  const duration = Math.max(props.durationSec, props.cues[props.cues.length - 1]?.end ?? 0, 1);
  const pxPerSec = zoom;
  const width = Math.max(viewportW, Math.ceil(duration * pxPerSec));
  const selected = props.cues.find((c) => c.id === props.activeCueId) ?? null;
  const playheadX = Math.max(0, Math.min(width, props.currentTime * pxPerSec));

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setViewportW(el.clientWidth || 800));
    ro.observe(el);
    setViewportW(el.clientWidth || 800);
    return () => ro.disconnect();
  }, []);

  // Default to fit on load / when duration becomes known.
  const didFitRef = useRef(false);
  useEffect(() => {
    if (didFitRef.current) return;
    if (!duration || !scrollRef.current) return;
    const vw = scrollRef.current.clientWidth || 800;
    const next = Math.max(20, Math.min(220, vw / Math.max(duration, 1)));
    setZoom(next);
    didFitRef.current = true;
  }, [duration]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
      const key = event.key.toLowerCase();
      const meta = event.metaKey || event.ctrlKey;

      if (key === " " || event.code === "Space") {
        event.preventDefault();
        props.onPlayPause();
        return;
      }
      if (meta && key === "z" && !event.shiftKey) {
        event.preventDefault();
        props.onUndo();
        return;
      }
      if (meta && key === "z" && event.shiftKey) {
        event.preventDefault();
        props.onRedo();
        return;
      }
      if (!meta && key === "s") {
        event.preventDefault();
        props.onSplitAtPlayhead();
        return;
      }
      if (!meta && key === "m") {
        event.preventDefault();
        if (selected) props.onMerge(selected.id);
        return;
      }
      if (!meta && (key === "delete" || key === "backspace")) {
        if (selected) {
          event.preventDefault();
          props.onDelete(selected.id);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [props, selected]);



  const seekFromClientX = (clientX: number, el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    const x = clientX - rect.left;
    props.onSeek(Math.max(0, Math.min(duration, x / pxPerSec)));
  };

  const onTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    seekFromClientX(e.clientX, e.currentTarget);
  };
  const onTrackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1) return;
    if ((e.target as HTMLElement).closest("button")) return;
    seekFromClientX(e.clientX, e.currentTarget);
  };


  // Auto-scroll to keep playhead visible while playing.
  useEffect(() => {
    if (!props.isPlaying) return;
    const el = scrollRef.current;
    if (!el) return;
    const x = props.currentTime * pxPerSec;
    const left = el.scrollLeft;
    const right = left + el.clientWidth;
    if (x < left + 40 || x > right - 80) {
      el.scrollLeft = Math.max(0, x - 80);
    }
  }, [props.currentTime, props.isPlaying, pxPerSec]);

  const onZoomWheel: React.WheelEventHandler<HTMLDivElement> = (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    const delta = -e.deltaY;
    setZoom((z) => Math.max(20, Math.min(220, z + (delta > 0 ? 6 : -6))));
  };

  const fit = () => {
    const vw = scrollRef.current?.clientWidth || 800;
    setZoom(Math.max(20, Math.min(220, vw / Math.max(duration, 1))));
  };

  return (
    <div className={styles.timeline}>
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

      <div className={styles.scrollArea} ref={scrollRef} onWheel={onZoomWheel}>
        <div className={styles.canvas} style={{ width }}>


          <div className={styles.track} style={{ width }} onPointerDown={onTrackPointerDown} onPointerMove={onTrackPointerMove}>
            <CueBlocks cues={props.cues} activeCueId={props.activeCueId} pxPerSec={pxPerSec} onSelect={props.onSelect} onSeek={props.onSeek} />
          </div>


          <div className={styles.playhead} style={{ left: playheadX }} aria-hidden="true">
            <span className={styles.playheadHead} />
            <span className={styles.playheadLine} />
          </div>
        </div>
      </div>
    </div>
  );
}
