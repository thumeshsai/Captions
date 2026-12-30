"use client";

import { startTransition, useEffect, useRef, useState } from "react";
import { ArrowUp, Captions, ChevronLeft, Pause, Play, Redo2, SlidersHorizontal, Sparkles, Type, Undo2, LayoutTemplate } from "lucide-react";
import styles from "./MobileEditor.module.css";
import { StyleDropdown, type StyleOption } from "./StyleDropdown";
import { MobileTimeline } from "./MobileTimeline";
import type { Cue } from "@/lib/subtitles/types";

type ToolId = "captions" | "templates" | "adjust" | "fonts";

export type MobileEditorProps = {
  onBack: () => void;
  canExport: boolean;
  isExporting: boolean;
  exportProgress: number;
  onExport: () => void;

  styleValue: string;
  styleOptions: StyleOption[];
  onStyleChange: (value: string) => void;
  styleDisabled?: boolean;

  preview: React.ReactNode;

  mediaRef: React.RefObject<HTMLMediaElement | null>;
  isPlaying: boolean;
  canPlay: boolean;
  playheadSec: number;
  durationSec: number;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;

  cues: Cue[];
  activeCueId: string | null;
  onSelectCue: (id: string) => void;
  onEditCue: (id: string) => void;

  onGenerate: () => void;
  canGenerate: boolean;
  generating: boolean;
  generateLabel: string;

  error: string | null;
  progressLabel?: string | null;
  showProgress?: boolean;
  progressPercent?: number;

  captionsPanel: React.ReactNode;
  templatesPanel: React.ReactNode;
  adjustPanel: React.ReactNode;
  fontsPanel: React.ReactNode;
  captionEditSignal?: number;
};

function fmt(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function MobileEditor(props: MobileEditorProps) {
  const [openTool, setOpenTool] = useState<ToolId | null>(null);
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ startY: number; startExpanded: boolean; dy: number; dragging: boolean; fromBody: boolean } | null>(null);

  const toggleTool = (tool: ToolId) => {
    setOpenTool((cur) => (cur === tool ? null : tool));
    setSheetExpanded(false);
  };

  const handledSignalRef = useRef(0);
  useEffect(() => {
    const sig = props.captionEditSignal ?? 0;
    if (!sig || sig === handledSignalRef.current) return;
    handledSignalRef.current = sig;
    startTransition(() => {
      setOpenTool("captions");
      setSheetExpanded(false);
    });
  }, [props.captionEditSignal]);

  const openCaptions = () => { setOpenTool("captions"); setSheetExpanded(false); };

  const handleEditCue = (id: string) => {
    props.onSelectCue(id);
    props.onEditCue(id);
    openCaptions();
  };

  const onHandlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button')) return;
    dragRef.current = { startY: e.clientY, startExpanded: sheetExpanded, dy: 0, dragging: true, fromBody: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onHandlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d?.dragging) return;
    d.dy = e.clientY - d.startY;
    if (d.fromBody) {
      // only treat as sheet drag when pulling down from top
      if (d.dy < 8) return;
      const body = bodyRef.current;
      if (body && body.scrollTop > 0) return;
    }
  };
  const onHandlePointerUp = () => {
    const d = dragRef.current;
    if (!d) return;
    const dy = d.dy;
    const fromBody = d.fromBody;
    dragRef.current = null;
    if (Math.abs(dy) < 8) return;
    if (fromBody) {
      const body = bodyRef.current;
      if (body && body.scrollTop > 0) return;
      if (dy > 30) {
        if (sheetExpanded) setSheetExpanded(false);
        else setOpenTool(null);
      }
      return;
    }
    if (dy < -20) { setSheetExpanded(true); return; }
    if (dy > 20) {
      if (sheetExpanded) setSheetExpanded(false);
      else setOpenTool(null);
    }
  };

  const sheetTitle = openTool === "captions" ? "Captions" : openTool === "templates" ? "Templates" : openTool === "adjust" ? "Adjust" : "Fonts";
  const sheetContent = openTool === "captions" ? props.captionsPanel : openTool === "templates" ? props.templatesPanel : openTool === "adjust" ? props.adjustPanel : props.fontsPanel;

  return (
    <div className={styles.root}>
      <div className={styles.topBar}>
        <button type="button" className={styles.iconBtn} aria-label="Back to dashboard" onClick={props.onBack}>
          <ChevronLeft size={20} />
        </button>
        <div className={styles.topCenter}>
          <StyleDropdown
            value={props.styleValue}
            options={props.styleOptions}
            onChange={props.onStyleChange}
            disabled={props.styleDisabled}
            ariaLabel="Caption style"
          />
        </div>
        <button
          type="button"
          className={`${styles.iconBtn} ${styles.exportBtn}`}
          aria-label={props.isExporting ? `Exporting ${props.exportProgress}%` : "Export"}
          onClick={props.onExport}
          disabled={!props.canExport || props.isExporting}
        >
          <ArrowUp size={20} />
        </button>
      </div>

      <div className={styles.previewArea}>
        <div className={styles.previewFrame} data-mobile-stage>
          {props.preview}
        </div>
      </div>

      {(props.error || (props.showProgress && props.progressLabel)) ? (
        <div className={styles.statusArea} aria-live="polite">
          {props.showProgress && props.progressLabel ? (
            <div className={styles.progressBanner}>
              <span>{props.progressLabel}{typeof props.progressPercent === "number" ? ` ${Math.round(props.progressPercent)}%` : ""}</span>
              <div className={styles.progressTrack}><div className={styles.progressFill} style={{ width: `${Math.max(4, props.progressPercent ?? 18)}%` }} /></div>
            </div>
          ) : null}
          {props.error ? <div className={styles.errorBanner} role="alert">{props.error}</div> : null}
        </div>
      ) : null}

      <div className={styles.transportRow}>
        <div className={styles.transportInner}>
          <div className={styles.transportLeft}>
            <button type="button" className={styles.transportBtn} aria-label={props.isPlaying ? "Pause" : "Play"} onClick={props.onTogglePlay} disabled={!props.canPlay}>
              {props.isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
            </button>
            <span className={styles.timeText}>{fmt(props.playheadSec)} / {fmt(props.durationSec)}</span>
          </div>
          <div className={styles.transportRight}>
            <button type="button" className={styles.transportBtn} aria-label="Undo" onClick={props.onUndo} disabled={!props.canUndo}>
              <Undo2 size={18} />
            </button>
            <button type="button" className={styles.transportBtn} aria-label="Redo" onClick={props.onRedo} disabled={!props.canRedo}>
              <Redo2 size={18} />
            </button>
          </div>
        </div>
      </div>

      <MobileTimeline
        mediaRef={props.mediaRef}
        cues={props.cues}
        duration={props.durationSec}
        onSeek={props.onSeek}
        onSelectCue={props.onSelectCue}
        onEditCue={handleEditCue}
        activeCueId={props.activeCueId}
      />

      <div className={styles.toolRow} aria-label="Editing tools">
        <button type="button" className={styles.toolItem} onClick={props.onGenerate} disabled={!props.canGenerate || props.generating}>
          <span className={styles.toolIcon}><Sparkles size={20} /></span>
          <span className={styles.toolLabel}>{props.generating ? "Working..." : props.generateLabel}</span>
        </button>
        <button type="button" className={`${styles.toolItem} ${openTool === "captions" ? styles.toolItemActive : ""}`} onClick={() => toggleTool("captions")} aria-pressed={openTool === "captions"}>
          <span className={styles.toolIcon}><Captions size={20} /></span>
          <span className={styles.toolLabel}>Captions</span>
        </button>
        <button type="button" className={`${styles.toolItem} ${openTool === "templates" ? styles.toolItemActive : ""}`} onClick={() => toggleTool("templates")} aria-pressed={openTool === "templates"}>
          <span className={styles.toolIcon}><LayoutTemplate size={20} /></span>
          <span className={styles.toolLabel}>Templates</span>
        </button>
        <button type="button" className={`${styles.toolItem} ${openTool === "adjust" ? styles.toolItemActive : ""}`} onClick={() => toggleTool("adjust")} aria-pressed={openTool === "adjust"}>
          <span className={styles.toolIcon}><SlidersHorizontal size={20} /></span>
          <span className={styles.toolLabel}>Adjust</span>
        </button>
        <button type="button" className={`${styles.toolItem} ${openTool === "fonts" ? styles.toolItemActive : ""}`} onClick={() => toggleTool("fonts")} aria-pressed={openTool === "fonts"}>
          <span className={styles.toolIcon}><Type size={20} /></span>
          <span className={styles.toolLabel}>Fonts</span>
        </button>
      </div>

      {openTool ? (
        <div className={styles.sheetOverlay} role="dialog" aria-modal="true" aria-label={sheetTitle} onClick={() => setOpenTool(null)}>
          <div
            ref={sheetRef}
            className={`${styles.sheet} ${sheetExpanded ? styles.sheetExpanded : ""}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              ref={handleRef}
              className={styles.sheetHandleArea}
              onPointerDown={onHandlePointerDown}
              onPointerMove={onHandlePointerMove}
              onPointerUp={onHandlePointerUp}
              onPointerCancel={() => { dragRef.current = null; }}
            >
              <div className={styles.sheetHandle} />
            </div>
            <div
              className={styles.sheetHeader}
              onPointerDown={onHandlePointerDown}
              onPointerMove={onHandlePointerMove}
              onPointerUp={onHandlePointerUp}
              onPointerCancel={() => { dragRef.current = null; }}
            >
              <h2 className={styles.sheetTitle}>{sheetTitle}</h2>
              <button type="button" className={styles.sheetDone} onClick={(e) => { e.stopPropagation(); setOpenTool(null); }}>Done</button>
            </div>
            <div
              ref={bodyRef}
              className={styles.sheetBody}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                const body = bodyRef.current;
                if (!body || body.scrollTop > 0) return;
                dragRef.current = { startY: e.clientY, startExpanded: sheetExpanded, dy: 0, dragging: true, fromBody: true };
              }}
              onPointerMove={onHandlePointerMove}
              onPointerUp={onHandlePointerUp}
              onPointerCancel={() => { dragRef.current = null; }}
            >
              {sheetContent}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
