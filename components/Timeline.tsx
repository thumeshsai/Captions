"use client";

import { ChevronDown, ChevronUp, Clock3, Combine, CopyPlus, Play, Redo2, Trash2, Undo2 } from "lucide-react";
import type { Cue } from "@/lib/subtitles/types";
import { validateTimes, type TimeValidation } from "@/lib/timeline/edit";
import styles from "./Timeline.module.css";

type TimelineProps = {
  cues: Cue[];
  activeCueId: string | null;
  canUndo: boolean;
  canRedo: boolean;
  onSelect: (id: string) => void;
  onEdit: (id: string, patch: Partial<Cue>) => void;
  onSplit: (id: string) => void;
  onMerge: (id: string) => void;
  onDelete: (id: string) => void;
  onNudge: (id: string, delta: number) => void;
  onMove: (id: string, direction: -1 | 1) => void;
  onUndo: () => void;
  onRedo: () => void;
};

function formatInput(value: number): string {
  return value.toFixed(3);
}

function CueRow({
  cue,
  index,
  active,
  validation,
  canMerge,
  onSelect,
  onEdit,
  onSplit,
  onMerge,
  onDelete,
  onNudge,
  onMove,
}: {
  cue: Cue;
  index: number;
  active: boolean;
  validation: TimeValidation;
  canMerge: boolean;
  onSelect: (id: string) => void;
  onEdit: (id: string, patch: Partial<Cue>) => void;
  onSplit: (id: string) => void;
  onMerge: (id: string) => void;
  onDelete: (id: string) => void;
  onNudge: (id: string, delta: number) => void;
  onMove: (id: string, direction: -1 | 1) => void;
}) {
  const invalid = !validation.startValid || !validation.endValid || validation.overlap;

  return (
    <article
      className={`${styles.cueRow} ${active ? styles.active : ""} ${invalid ? styles.invalid : ""}`}
    >
      <div className={styles.rowTop}>
        <button
          type="button"
          className={styles.playButton}
          title={`Play from cue ${index + 1}`}
          aria-label={`Play from cue ${index + 1}`}
          onClick={() => onSelect(cue.id)}
        >
          <Play size={12} />
        </button>
        <span className={styles.cueNumber}>{String(index + 1).padStart(2, "0")}</span>
        <div className={styles.timeInputs}>
          <label>
            <span className={styles.srOnly}>Start time</span>
            <input
              type="number"
              step="0.1"
              min="0"
              value={formatInput(cue.start)}
              aria-invalid={!validation.startValid || validation.overlap}
              onChange={(event) => onEdit(cue.id, { start: Number(event.target.value) })}
            />
          </label>
          <span aria-hidden="true">→</span>
          <label>
            <span className={styles.srOnly}>End time</span>
            <input
              type="number"
              step="0.1"
              min="0"
              value={formatInput(cue.end)}
              aria-invalid={!validation.endValid || validation.overlap}
              onChange={(event) => onEdit(cue.id, { end: Number(event.target.value) })}
            />
          </label>
        </div>
        <div className={styles.rowActions}>
          <button type="button" title="Nudge earlier 0.1s" aria-label="Nudge earlier 0.1s" onClick={() => onNudge(cue.id, -0.1)}>
            <ChevronDown size={13} />
          </button>
          <button type="button" title="Nudge later 0.1s" aria-label="Nudge later 0.1s" onClick={() => onNudge(cue.id, 0.1)}>
            <ChevronUp size={13} />
          </button>
          <button type="button" title="Move up" aria-label="Move up" disabled={index === 0} onClick={() => onMove(cue.id, -1)}>
            <ChevronUp size={13} />
          </button>
          <button type="button" title="Move down" aria-label="Move down" onClick={() => onMove(cue.id, 1)}>
            <ChevronDown size={13} />
          </button>
          <button type="button" title="Split cue" aria-label="Split cue" onClick={() => onSplit(cue.id)}>
            <CopyPlus size={13} />
          </button>
          <button type="button" title="Merge with next" aria-label="Merge with next" disabled={!canMerge} onClick={() => onMerge(cue.id)}>
            <Combine size={13} />
          </button>
          <button type="button" title="Delete cue" aria-label="Delete cue" className={styles.danger} onClick={() => onDelete(cue.id)}>
            <Trash2 size={13} />
          </button>
        </div>
      </div>
      <textarea
        rows={2}
        value={cue.text}
        aria-label={`Cue ${index + 1} text`}
        onChange={(event) => onEdit(cue.id, { text: event.target.value })}
      />
      {invalid && (
        <p className={styles.errorText} role="alert">
          {validation.overlap ? "Cue overlaps the next one." : "Start must be before end."}
        </p>
      )}
    </article>
  );
}

export function Timeline(props: TimelineProps) {
  const validation = validateTimes(props.cues);

  return (
    <div className={styles.timeline}>
      <div className={styles.timelineToolbar}>
        <span className={styles.toolbarLabel}>
          <Clock3 size={13} aria-hidden="true" /> {props.cues.length} cues
        </span>
        <div className={styles.toolbarActions}>
          <button type="button" onClick={props.onUndo} disabled={!props.canUndo} aria-label="Undo">
            <Undo2 size={14} /> Undo
          </button>
          <button type="button" onClick={props.onRedo} disabled={!props.canRedo} aria-label="Redo">
            <Redo2 size={14} /> Redo
          </button>
        </div>
      </div>

      <div className={styles.cueList}>
        {props.cues.map((cue, index) => (
          <CueRow
            key={cue.id}
            cue={cue}
            index={index}
            active={props.activeCueId === cue.id}
            validation={validation[cue.id] ?? { startValid: true, endValid: true, overlap: false }}
            canMerge={index < props.cues.length - 1}
            onSelect={props.onSelect}
            onEdit={props.onEdit}
            onSplit={props.onSplit}
            onMerge={props.onMerge}
            onDelete={props.onDelete}
            onNudge={props.onNudge}
            onMove={props.onMove}
          />
        ))}
      </div>
    </div>
  );
}
