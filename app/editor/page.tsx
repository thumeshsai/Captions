"use client";
import { listImageRecords, saveImageRecord, getImageRecord, type StoredImageRecord } from "@/lib/captions/assets/imageStore";
import { readImageAsset, IMAGE_ACCEPT } from "@/lib/captions/assets/imageImport";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";

import { ProjectStorageScope } from "@/components/ProjectStorageScope";
import {
  AlertCircle,
  Captions,
  Check,
  ChevronDown,
  Clapperboard,
  FileDown,
  Loader2,
  Pencil,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { EditorShell } from "@/components/EditorShell";
import { MobileEditor } from "@/components/MobileEditor";
import { TemplateCard } from "@/components/TemplateCard";
import { Timeline } from "@/components/Timeline";
import { VideoPreview } from "@/components/VideoPreview";
import { prepareAudioChunks } from "@/lib/audio";
import { decodeAndResampleToMono16k } from "@/lib/audio/decode";
import { downsamplePeaks } from "@/lib/timeline/waveform";
import type { MediaSelection } from "@/lib/media/types";
import { getMediaKind } from "@/lib/media/validate";
import { readMediaDuration } from "@/lib/media/readMediaDuration";
import { loadMediaSelection, saveMediaSelection } from "@/lib/media/storage";
import { clearActiveProject, clearPendingHandoff, getProjectStorageScope, readActiveProject, readPendingHandoff, readProjectDraft, saveProjectDraft, touchProject, upsertProject, writeActiveProject } from "@/lib/projects/storage";
import type { ProjectEditorDraft, ProjectHandoff, ProjectRecord, ProjectType } from "@/lib/projects/types";
import { SAMPLE_PROJECTS } from "@/lib/samples/manifest";
import type { LanguageCode, TranscribeMode } from "@/lib/sarvam/types";
import { buildCues } from "@/lib/subtitles/cues";
import { applyCuePatch } from "@/lib/subtitles/karaoke";
import { downloadCueFile, downloadVideoWithCaptions } from "@/lib/subtitles/export";
import type { Cue, WordsPerLine } from "@/lib/subtitles/types";
import { mergeCueWithNext, moveCue, nudgeCue, splitCue } from "@/lib/timeline/edit";
import {
  CAPTION_ANIMATION_OPTIONS,
  CAPTION_FONT_OPTIONS,
  CAPTION_FONT_STACK,
  CAPTION_STYLE_PRESETS,
  DEFAULT_CAPTION_BOX,
  DEFAULT_CAPTION_SETTINGS,
  clampCaptionBox,
  getCaptionStylePreset,
  migrateCaptionBox,
  normalizeCaptionStyleId,
  type CaptionAnimation,
  type CaptionFont,
  type CaptionSettings,
} from "@/lib/timeline/types";
import { orchestrateTranscription, type TranscriptionProgress } from "@/lib/transcribe";
import { commitGenerationCredit, dispatchCreditsUpdate, fetchCredits, releaseGenerationCredit, reserveGenerationCredit } from "@/lib/credits/client";
import type { TranscriptItem } from "@/lib/sarvam/types";
import styles from "./page.module.css";

const OUTPUT_STYLES: { value: TranscribeMode; label: string; note: string }[] = [
  { value: "transcribe", label: "Native script", note: "Telugu / Devanagari / Tamil script" },
  { value: "codemix", label: "Mixed", note: "Indic words + English words in Latin" },
  { value: "translit", label: "Roman script", note: "Tenglish-style romanization" },
  { value: "translate", label: "English", note: "Translated to English" },
];

const LANGUAGES: { value: LanguageCode; label: string }[] = [
  { value: "unknown", label: "Auto-detect" },
  { value: "te-IN", label: "Telugu" },
  { value: "hi-IN", label: "Hindi" },
  { value: "en-IN", label: "English" },
  { value: "ta-IN", label: "Tamil" },
  { value: "kn-IN", label: "Kannada" },
  { value: "ml-IN", label: "Malayalam" },
];

const STORAGE_KEY_BASE = "captionstudios.session.v1";
function sessionStorageKey(): string {
  const scope = getProjectStorageScope();
  return scope ? `${STORAGE_KEY_BASE}::${scope}` : STORAGE_KEY_BASE;
}
const LEGACY_KARAOKE_HIGHLIGHT = "#facc15";




type StyleCacheEntry = { items: TranscriptItem[]; cues: Cue[]; wordsPerLine: WordsPerLine };
type StyleCache = Partial<Record<string, StyleCacheEntry>>;

function styleCacheKey(fileName: string, languageCode: LanguageCode, mode: TranscribeMode): string {
  return `${fileName}::${languageCode}::${mode}`;
}

type PersistedState = {
  languageCode: LanguageCode;
  mode: TranscribeMode;
  wordsPerLine: WordsPerLine;
  keyterms: string;
  addBom: boolean;
  captionSettings: CaptionSettings;
  cues: Cue[];
  transcriptItems: TranscriptItem[];
  transcriptMeta: { fileName: string; mode: TranscribeMode; languageCode: LanguageCode } | null;
  styleCache?: StyleCache;
};

type HistoryState = {
  past: Cue[][];
  present: Cue[];
  future: Cue[][];
};

type Phase = "idle" | "extracting" | "transcribing" | "building" | "done";

function normalizeHexColor(value: unknown, fallback: string): string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
}

function readPersistedState(): PersistedState | null {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.localStorage.getItem(sessionStorageKey());
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const storedCaption = parsed.captionSettings;
    const storedFont = storedCaption?.font;
    const storedPosition = storedCaption?.position;
    const storedFontSize = storedCaption?.fontSize;
    const storedHighlightColor = storedCaption?.highlightColor;
    const storedWordHighlight = storedCaption?.wordHighlight;
    const storedAnimation = storedCaption?.animation;
    const normalizedHighlight = normalizeHexColor(storedHighlightColor, DEFAULT_CAPTION_SETTINGS.highlightColor);

    return {
      languageCode: LANGUAGES.some((item) => item.value === parsed.languageCode)
        ? (parsed.languageCode as LanguageCode)
        : "unknown",
      mode: OUTPUT_STYLES.some((item) => item.value === parsed.mode)
        ? (parsed.mode as TranscribeMode)
        : "transcribe",
      wordsPerLine: [1, 2, 3].includes(parsed.wordsPerLine as number)
        ? (parsed.wordsPerLine as WordsPerLine)
        : 3,
      keyterms: typeof parsed.keyterms === "string" ? parsed.keyterms : "",
      addBom: typeof parsed.addBom === "boolean" ? parsed.addBom : false,
      captionSettings: {
        fontSize:
          typeof storedFontSize === "number" && Number.isFinite(storedFontSize)
            ? Math.min(38, Math.max(18, storedFontSize))
            : DEFAULT_CAPTION_SETTINGS.fontSize,
        position: (storedPosition === "top" || storedPosition === "middle" || storedPosition === "bottom")
          ? storedPosition
          : DEFAULT_CAPTION_SETTINGS.position,
        box: migrateCaptionBox({
          box: (storedCaption as { box?: unknown } | undefined)?.box as { cx?: number; cy?: number; scale?: number } | undefined,
          position: storedPosition,
          fontSize: storedFontSize,
          baseFontSize: getCaptionStylePreset(normalizeCaptionStyleId(storedCaption?.captionStyle)).fontSize,
        }),
        font: CAPTION_FONT_OPTIONS.some((item) => item.value === storedFont)
          ? (storedFont as CaptionFont)
          : DEFAULT_CAPTION_SETTINGS.font,
        highlightColor:
          normalizedHighlight.toLowerCase() === LEGACY_KARAOKE_HIGHLIGHT
            ? DEFAULT_CAPTION_SETTINGS.highlightColor
            : normalizedHighlight,
        wordHighlight:
          typeof storedWordHighlight === "boolean"
            ? storedWordHighlight
            : DEFAULT_CAPTION_SETTINGS.wordHighlight,
        captionStyle: normalizeCaptionStyleId(storedCaption?.captionStyle),
        animation:
          typeof storedAnimation === "string" &&
          CAPTION_ANIMATION_OPTIONS.some((o) => o.value === storedAnimation)
            ? (storedAnimation as CaptionAnimation)
            : DEFAULT_CAPTION_SETTINGS.animation,
      },
      cues: Array.isArray(parsed.cues)
        ? parsed.cues
            .filter((c): c is Cue => !!c && typeof c === "object")
            .map((c: Record<string, unknown>, i) => ({
              id: typeof c.id === "string" ? c.id : `cue-${i + 1}`,
              start: typeof c.start === "number" && Number.isFinite(c.start) ? Math.max(0, c.start) : 0,
              end: typeof c.end === "number" && Number.isFinite(c.end) ? Math.max(0, c.end) : 0,
              text: typeof c.text === "string" ? c.text : "",
              words: Array.isArray(c.words) ? c.words : undefined,
            }))
            .filter((c) => c.end > c.start || c.text.trim().length > 0)
        : [],
      transcriptItems: Array.isArray((parsed as Record<string, unknown>).transcriptItems)
        ? ((parsed as Record<string, unknown>).transcriptItems as TranscriptItem[]).filter((t) => t && typeof t.text === "string")
        : [],
      transcriptMeta: (parsed as Record<string, unknown>).transcriptMeta && typeof (parsed as Record<string, unknown>).transcriptMeta === "object"
        ? {
            fileName: typeof ((parsed as Record<string, unknown>).transcriptMeta as Record<string, unknown>).fileName === "string" ? (((parsed as Record<string, unknown>).transcriptMeta as Record<string, unknown>).fileName as string) : "",
            mode: OUTPUT_STYLES.some((item) => item.value === ((parsed as Record<string, unknown>).transcriptMeta as Record<string, unknown>).mode) ? (((parsed as Record<string, unknown>).transcriptMeta as Record<string, unknown>).mode as TranscribeMode) : "transcribe",
            languageCode: LANGUAGES.some((item) => item.value === ((parsed as Record<string, unknown>).transcriptMeta as Record<string, unknown>).languageCode) ? (((parsed as Record<string, unknown>).transcriptMeta as Record<string, unknown>).languageCode as LanguageCode) : "unknown",
          }
        : null,
    };
  } catch {
    // Storage may be unavailable or contain bad data - safe to ignore.
    return null;
  }
}

const subscribeNoop = () => () => {};
const getMountedClient = () => true;
const getMountedServer = () => false;

function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function StudioLoadingShell() {
  return (
    <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', background: '#0c0b0a', color: '#f5f1eb', fontFamily: 'sans-serif' }}>
      <div style={{ opacity: 0.7, fontSize: 14 }}>Loading studio...</div>
    </main>
  );
}

function StudioApp() {

  const initialHandoff = useMemo(() => {
    try { return readActiveProject(); } catch { return null; }
  }, []);
  const isSampleHandoff = initialHandoff?.projectType === "sample";
  const initialSession = useMemo(() => {
    try { return isSampleHandoff ? null : readPersistedState(); } catch { return null; }
  }, [isSampleHandoff]);
  const [project, setProject] = useState<ProjectHandoff | null>(initialHandoff);
  // Keep the editor hidden until both the project draft and its media have been checked.
  const [isRestoring, setIsRestoring] = useState(true);
  const [isMobile, setIsMobile] = useState(false);
  const [captionEditSignal, setCaptionEditSignal] = useState(0);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  const projectType: ProjectType = project?.projectType ?? "upload";
  const isSampleProject = projectType === "sample";
  const [selection, setSelection] = useState<MediaSelection | null>(null);
  const [languageCode, setLanguageCode] = useState<LanguageCode>(initialSession?.languageCode ?? "unknown");
  const [mode, setMode] = useState<TranscribeMode>(initialSession?.mode ?? "transcribe");
  const [wordsPerLine, setWordsPerLine] = useState<WordsPerLine>(initialSession?.wordsPerLine ?? 3);
  const [keyterms, setKeyterms] = useState(initialSession?.keyterms ?? "");
  const [addBom, setAddBom] = useState(initialSession?.addBom ?? false);
  const [captionSettings, setCaptionSettings] = useState<CaptionSettings>(
    initialSession?.captionSettings ?? DEFAULT_CAPTION_SETTINGS,
  );
  const [transcriptMeta, setTranscriptMeta] = useState<PersistedState["transcriptMeta"]>(initialSession?.transcriptMeta ?? null);
  const [history, setHistory] = useState<HistoryState>({
    past: [],
    present: initialSession?.cues ?? [],
    future: [],
  });
  const [progress, setProgress] = useState<TranscriptionProgress | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [creditsRemaining, setCreditsRemaining] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isExportingVideo, setIsExportingVideo] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [editingCueId, setEditingCueId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState("");
  const editCommitRef = useRef(false);
  const editingDraftRef = useRef("");
  const captionListRef = useRef<HTMLDivElement | null>(null);
  const userScrollPauseUntilRef = useRef(0);
  const [waveformPeaks, setWaveformPeaks] = useState<number[]>([]);

  // Compute waveform peaks for uploaded media so the timeline shows audio waves immediately
  // (sample projects may already restore peaks from draft; generation also computes them).
  useEffect(() => {
    if (!selection?.file || selection.file.size <= 0) return;
    if (waveformPeaks.length > 0) return;
    if (phase === "extracting" || phase === "transcribing" || phase === "building") return;
    let cancelled = false;
    (async () => {
      try {
        const decoded = await decodeAndResampleToMono16k(selection.file);
        if (cancelled) return;
        setWaveformPeaks(downsamplePeaks(decoded.samples, 1000));
      } catch {
        // Ignore: Timeline has a fallback decode path; some formats may not decode here.
      }
    })();
    return () => { cancelled = true; };
  }, [selection?.file, selection?.url, waveformPeaks.length, phase]);
  const [playheadSec, setPlayheadSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [importedImages, setImportedImages] = useState<StoredImageRecord[]>([]);
  const [imageImportError, setImageImportError] = useState<string | null>(null);
  const imageFileInputRef = useRef<HTMLInputElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const saveSeqRef = useRef(0);
  const lastSavedFingerprintRef = useRef<string>("");
  const [exportMeta, setExportMeta] = useState<{ exportStatus: "none" | "exported"; lastExportedAt?: string; lastExportedFileName?: string; hasUnexportedChanges?: boolean }>({ exportStatus: "none", hasUnexportedChanges: false });
  const [projectName, setProjectName] = useState<string>(initialHandoff?.name ?? "Untitled project");
  const exportedFingerprintRef = useRef<string>("");
  const [thumbnailDataUrl, setThumbnailDataUrl] = useState<string | undefined>(undefined);
  const thumbnailCapturedRef = useRef<string>("");
  const relinkInputRef = useRef<HTMLInputElement | null>(null);

  const objectUrl = useRef<string | null>(null);
  const mediaRef = useRef<HTMLMediaElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const retryRef = useRef<((chunkIndex: number) => Promise<void>) | null>(null);
  const progressRef = useRef<TranscriptionProgress | null>(null);
  const lastItemsRef = useRef<TranscriptItem[]>(initialSession?.transcriptItems ?? []);
  const prevWordsPerLine = useRef<WordsPerLine>(initialSession?.wordsPerLine ?? 3);

  const cues = history.present;
  const cuesRef = useRef(cues);
  useEffect(() => { cuesRef.current = cues; }, [cues]);
  const captionSettingsRef = useRef(captionSettings);
  useEffect(() => { captionSettingsRef.current = captionSettings; }, [captionSettings]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try { const images = await listImageRecords(); if (!cancelled) setImportedImages(images); } catch {}
    })();
    return () => { cancelled = true; };
  }, []);
  const styleCacheRef = useRef<StyleCache>((initialSession?.styleCache as StyleCache | undefined) ?? {});
  const [styleCacheKeys, setStyleCacheKeys] = useState<string[]>(() => Object.keys((initialSession?.styleCache as StyleCache | undefined) ?? {}));
  const syncStyleCacheKeys = useCallback(() => {
    setStyleCacheKeys(Object.keys(styleCacheRef.current));
  }, []);
  const activeCacheKey = selection ? styleCacheKey(selection.file.name, languageCode, mode) : '';
  const activeStyleCached = Boolean(activeCacheKey && styleCacheKeys.includes(activeCacheKey));
  const [styleMenuOpen, setStyleMenuOpen] = useState(false);
  const [styleMenuIndex, setStyleMenuIndex] = useState(0);
  const styleMenuRef = useRef<HTMLDivElement | null>(null);
  const styleMenuButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!styleMenuOpen) return;
    const onDocMouseDown = (e: MouseEvent) => {
      const root = styleMenuRef.current;
      if (root && !root.contains(e.target as Node)) setStyleMenuOpen(false);
    };
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, [styleMenuOpen]);

  const openStyleMenu = () => {
    if (busy) return;
    const idx = Math.max(0, OUTPUT_STYLES.findIndex((s) => s.value === mode));
    setStyleMenuIndex(idx);
    setStyleMenuOpen(true);
  };
  const closeStyleMenu = (focusButton = true) => {
    setStyleMenuOpen(false);
    if (focusButton) requestAnimationFrame(() => styleMenuButtonRef.current?.focus());
  };
  const selectStyleMode = (next: TranscribeMode) => {
    handleModeChange(next);
    closeStyleMenu(true);
  };
  const onStyleMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!styleMenuOpen) {
      if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") { e.preventDefault(); openStyleMenu(); }
      return;
    }
    if (e.key === "Escape") { e.preventDefault(); closeStyleMenu(true); return; }
    if (e.key === "ArrowDown") { e.preventDefault(); setStyleMenuIndex((i) => Math.min(OUTPUT_STYLES.length - 1, i + 1)); return; }
    if (e.key === "ArrowUp") { e.preventDefault(); setStyleMenuIndex((i) => Math.max(0, i - 1)); return; }
    if (e.key === "Home") { e.preventDefault(); setStyleMenuIndex(0); return; }
    if (e.key === "End") { e.preventDefault(); setStyleMenuIndex(OUTPUT_STYLES.length - 1); return; }
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const item = OUTPUT_STYLES[styleMenuIndex];
      if (item) selectStyleMode(item.value);
    }
  };

  // Persist settings and timeline so refresh keeps the current state (legacy/global session).
  useEffect(() => {
    if (isRestoring || isSampleProject) return;
    try {
      if (selection && lastItemsRef.current.length > 0) {
        const key = styleCacheKey(selection.file.name, languageCode, mode);
        styleCacheRef.current[key] = { items: lastItemsRef.current, cues, wordsPerLine };
        syncStyleCacheKeys();
      }
      const state: PersistedState = {
        languageCode,
        mode,
        wordsPerLine,
        keyterms,
        addBom,
        captionSettings,
        cues,
        transcriptItems: lastItemsRef.current,
        transcriptMeta,
        styleCache: styleCacheRef.current,
      };
      localStorage.setItem(sessionStorageKey(), JSON.stringify(state));
    } catch {
      // Private mode or quota - ignore.
    }
  }, [isRestoring, languageCode, mode, wordsPerLine, keyterms, addBom, captionSettings, cues, transcriptMeta, selection, isSampleProject, syncStyleCacheKeys]);

  // Per-project autosave (debounced). Never saves sample projects.
  useEffect(() => {
    if (isRestoring || isSampleProject) return;
    if (!project || project.projectType !== "upload") return;
    if (!selection) return;

    const draft: ProjectEditorDraft = {
      version: 1,
      projectId: project.projectId,
      projectType: "upload",
      name: projectName || selection.file.name.replace(/\.[^.]+$/, "") || "Untitled project",
      createdAt: project.createdAt,
      updatedAt: new Date().toISOString(),
      lastSavedAt: new Date().toISOString(),
      status: exportMeta.exportStatus === "exported" && !exportMeta.hasUnexportedChanges ? "exported" : "draft",
      fileName: selection.file.name,
      mediaKind: selection.kind,
      durationSec: selection.durationSec,
      thumbnailDataUrl: thumbnailDataUrl,
      languageCode,
      mode,
      wordsPerLine,
      keyterms,
      addBom,
      captionSettings,
      cues,
      transcriptItems: lastItemsRef.current,
      transcriptMeta,
      styleCache: styleCacheRef.current as ProjectEditorDraft["styleCache"],
      waveformPeaks,
      exportStatus: exportMeta.exportStatus,
      lastExportedAt: exportMeta.lastExportedAt,
      lastExportedFileName: exportMeta.lastExportedFileName,
      hasUnexportedChanges: exportMeta.hasUnexportedChanges,
    };

    const contentFingerprint = JSON.stringify({
      projectId: draft.projectId,
      name: draft.name,
      languageCode: draft.languageCode,
      mode: draft.mode,
      wordsPerLine: draft.wordsPerLine,
      keyterms: draft.keyterms,
      addBom: draft.addBom,
      captionSettings: draft.captionSettings,
      cues: draft.cues,
      transcriptItems: draft.transcriptItems,
      transcriptMeta: draft.transcriptMeta,
      styleCache: draft.styleCache,
      waveformPeaks: draft.waveformPeaks,
      fileName: draft.fileName,
      durationSec: draft.durationSec,
      thumbnailDataUrl: draft.thumbnailDataUrl,
    });
    const hasUnexportedChanges = draft.exportStatus === "exported"
      ? (exportedFingerprintRef.current ? contentFingerprint !== exportedFingerprintRef.current : Boolean(draft.hasUnexportedChanges))
      : false;
    if (hasUnexportedChanges !== draft.hasUnexportedChanges) {
      draft.hasUnexportedChanges = hasUnexportedChanges;
      draft.status = hasUnexportedChanges ? "draft" : draft.status;
    }
    if (exportMeta.exportStatus === "exported" && hasUnexportedChanges !== exportMeta.hasUnexportedChanges) {
      // Defer state sync to avoid render loop inside effect body.
      queueMicrotask(() => setExportMeta((prev) => prev.hasUnexportedChanges === hasUnexportedChanges ? prev : { ...prev, hasUnexportedChanges }));
    }
    const fingerprint = JSON.stringify({ contentFingerprint, exportMeta: draft.exportStatus, lastExportedAt: draft.lastExportedAt, hasUnexportedChanges: draft.hasUnexportedChanges });
    if (fingerprint === lastSavedFingerprintRef.current) return;

    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    const seq = ++saveSeqRef.current;
    queueMicrotask(() => { if (seq === saveSeqRef.current) setSaveStatus((prev) => (prev === "saving" ? prev : "saving")); });

    const record: ProjectRecord = {
      projectId: draft.projectId,
      projectType: "upload",
      name: draft.name,
      createdAt: draft.createdAt,
      updatedAt: draft.updatedAt,
      fileName: draft.fileName,
      mediaKind: draft.mediaKind,
      durationSec: draft.durationSec,
      status: draft.status,
      lastOpenedAt: new Date().toISOString(),
      lastSavedAt: draft.lastSavedAt,
      lastEditedAt: draft.updatedAt,
      thumbnailDataUrl: draft.thumbnailDataUrl,
      selectedOutputStyle: draft.mode,
      selectedTemplate: draft.captionSettings.captionStyle,
      exportStatus: draft.exportStatus,
      lastExportedAt: draft.lastExportedAt,
      lastExportedFileName: draft.lastExportedFileName,
      hasUnexportedChanges: draft.hasUnexportedChanges,
    };

    // localStorage writes are synchronous. Flush the latest draft on pagehide so
    // a hard refresh cannot discard the pending 800ms autosave.
    const persistDraftNow = () => {
      saveProjectDraft(draft);
      upsertProject(record);
      lastSavedFingerprintRef.current = fingerprint;
    };
    const handlePageHide = () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      try {
        persistDraftNow();
      } catch {
        // The regular autosave will surface storage failures in the UI.
      }
    };
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("beforeunload", handlePageHide);

    saveTimerRef.current = window.setTimeout(() => {
      try {
        persistDraftNow();
        if (seq === saveSeqRef.current) {
          setSaveStatus("saved");
        }
      } catch {
        if (seq === saveSeqRef.current) setSaveStatus("error");
      }
    }, 800);

    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("beforeunload", handlePageHide);
    };
  }, [isRestoring, isSampleProject, project, selection, projectName, languageCode, mode, wordsPerLine, keyterms, addBom, captionSettings, cues, transcriptMeta, waveformPeaks, exportMeta, thumbnailDataUrl]);

  useEffect(() => {
    let cancelled = false;

    const restoreProject = async () => {
      try {
        let handoff = readActiveProject();
        // A signed-out "Try in editor" handoff is one-time: drop it even if unused.
        const pending = readPendingHandoff();
        if (pending) clearPendingHandoff();
        if (!handoff) {
          if (pending) {
            handoff = pending;
            try { writeActiveProject(pending); } catch { /* ignore */ }
          }
        }
        if (cancelled) return;

        if (handoff) {
          setProject(handoff);
          try {
            touchProject(handoff);
          } catch {
            // Project list metadata must not prevent restoring the editor draft.
          }
        }

        // Sample projects: prefer a saved draft/media (dashboard preloads them) so
        // opening is instant and works offline after first load. Fall back to the
        // static manifest + captions JSON when no local draft exists.
        if (handoff?.projectType === "sample" && handoff.sampleId) {
          const sample = SAMPLE_PROJECTS.find((item) => item.id === handoff.sampleId);
          if (!sample) {
            setError("Sample project could not be found. Please return to Dashboard.");
            return;
          }

          const draft = handoff.projectId ? readProjectDraft(handoff.projectId) : null;
          if (draft) {
            setProjectName(draft.name || handoff.name || sample.title);
            setLanguageCode(draft.languageCode);
            setMode(draft.mode);
            setWordsPerLine(draft.wordsPerLine);
            prevWordsPerLine.current = draft.wordsPerLine;
            setKeyterms(draft.keyterms || "");
            setAddBom(Boolean(draft.addBom));
            setCaptionSettings(draft.captionSettings ?? DEFAULT_CAPTION_SETTINGS);
            setTranscriptMeta(draft.transcriptMeta ?? null);
            lastItemsRef.current = Array.isArray(draft.transcriptItems) ? draft.transcriptItems : [];
            styleCacheRef.current = (draft.styleCache ?? {}) as StyleCache;
            syncStyleCacheKeys();
            setHistory({ past: [], present: Array.isArray(draft.cues) ? draft.cues : [], future: [] });
            setWaveformPeaks(Array.isArray(draft.waveformPeaks) ? draft.waveformPeaks : []);
            setThumbnailDataUrl(draft.thumbnailDataUrl);
            thumbnailCapturedRef.current = draft.thumbnailDataUrl ? handoff.projectId ?? "" : "";
            setExportMeta({
              exportStatus: draft.exportStatus ?? "none",
              lastExportedAt: draft.lastExportedAt,
              lastExportedFileName: draft.lastExportedFileName,
              hasUnexportedChanges: draft.hasUnexportedChanges ?? false,
            });
            if ((draft.exportStatus ?? "none") === "exported") {
              exportedFingerprintRef.current = JSON.stringify({
                projectId: handoff.projectId ?? "legacy-local",
                name: draft.name || handoff.name || sample.title,
                languageCode: draft.languageCode,
                mode: draft.mode,
                wordsPerLine: draft.wordsPerLine,
                keyterms: draft.keyterms || "",
                addBom: Boolean(draft.addBom),
                captionSettings: draft.captionSettings ?? DEFAULT_CAPTION_SETTINGS,
                cues: Array.isArray(draft.cues) ? draft.cues : [],
                transcriptItems: Array.isArray(draft.transcriptItems) ? draft.transcriptItems : [],
                transcriptMeta: draft.transcriptMeta ?? null,
                styleCache: (draft.styleCache ?? {}) as StyleCache,
                waveformPeaks: Array.isArray(draft.waveformPeaks) ? draft.waveformPeaks : [],
                fileName: draft.fileName,
                durationSec: draft.durationSec,
                thumbnailDataUrl: draft.thumbnailDataUrl,
              });
            }
            if (draft.lastSavedAt) {
              setSaveStatus("saved");
            }

            // Show the editor immediately; load the heavy media blob in the background.
            if (!cancelled) setIsRestoring(false);

            const stored = await loadMediaSelection(handoff.projectId);
            if (cancelled) return;
            if (stored && stored.blob instanceof Blob) {
              const expectedFileName = draft.fileName || handoff.fileName;
              if (!expectedFileName || stored.name === expectedFileName) {
                const file = new File([stored.blob], stored.name, { type: stored.type || stored.blob.type || "video/mp4" });
                const url = URL.createObjectURL(file);
                objectUrl.current = url;
                setSelection({ file, url, durationSec: stored.durationSec, kind: stored.kind });
                setPhase(draft.cues?.length ? "done" : "idle");
                setError(null);
                return;
              }
            }

            // Draft exists but local media is missing; fall back to remote sample URL.
            const fallbackName = draft.fileName || handoff.fileName || `${sample.id}.mp4`;
            const sampleFile = new File([], fallbackName, { type: "video/mp4" });
            setSelection({ file: sampleFile, url: sample.video, durationSec: sample.durationSec, kind: "video" });
            setPhase(draft.cues?.length ? "done" : "idle");
            setError(null);
            return;
          }

          // No local draft yet: load captions from the static sample manifest.
          try {
            const captionsFile = handoff.sampleCaptionsFile || sample.captions;
            const selectedMode = handoff.sampleMode || sample.mode;
            const selectedLanguageCode = handoff.sampleLanguageCode || sample.languageCode;
            const res = await fetch(captionsFile, { cache: "force-cache" });
            if (!res.ok) throw new Error(`Could not load sample captions (${res.status}).`);
            const data = (await res.json()) as { items?: TranscriptItem[]; cues?: Cue[]; wordsPerLine?: WordsPerLine };
            const items = Array.isArray(data.items) ? data.items : [];
            const cuesData = Array.isArray(data.cues) ? data.cues : [];
            const wpl = (data.wordsPerLine === 1 || data.wordsPerLine === 2 || data.wordsPerLine === 3 ? data.wordsPerLine : 3) as WordsPerLine;
            const fallbackName = `${sample.id}.mp4`;
            const sampleFile = new File([], fallbackName, { type: "video/mp4" });
            setProjectName(handoff.name || sample.title);
            setSelection({ file: sampleFile, url: sample.video, durationSec: sample.durationSec, kind: "video" });
            setLanguageCode(selectedLanguageCode);
            setMode(selectedMode);
            const key = styleCacheKey(fallbackName, selectedLanguageCode, selectedMode);
            const nextCache: StyleCache = { [key]: { items, cues: cuesData, wordsPerLine: wpl } };
            styleCacheRef.current = nextCache;
            syncStyleCacheKeys();
            lastItemsRef.current = items;
            setWordsPerLine(wpl);
            prevWordsPerLine.current = wpl;
            setTranscriptMeta({ fileName: fallbackName, mode: selectedMode, languageCode: selectedLanguageCode });
            setHistory({ past: [], present: cuesData, future: [] });
            setPhase("done");
            setError(null);
            return;
          } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Could not load this sample.");
            return;
          }
        }

        // For a named project, the project-specific draft is authoritative.
        // The legacy/global session is used only when there is no project handoff.
        const draft = handoff?.projectId ? readProjectDraft(handoff.projectId) : null;

        if (draft) {
          setProjectName(draft.name || handoff?.name || "Untitled project");
          setLanguageCode(draft.languageCode);
          setMode(draft.mode);
          setWordsPerLine(draft.wordsPerLine);
          prevWordsPerLine.current = draft.wordsPerLine;
          setKeyterms(draft.keyterms || "");
          setAddBom(Boolean(draft.addBom));
          setCaptionSettings(draft.captionSettings ?? DEFAULT_CAPTION_SETTINGS);
          setTranscriptMeta(draft.transcriptMeta ?? null);
          lastItemsRef.current = Array.isArray(draft.transcriptItems) ? draft.transcriptItems : [];
          styleCacheRef.current = (draft.styleCache ?? {}) as StyleCache;
          syncStyleCacheKeys();
          setHistory({ past: [], present: Array.isArray(draft.cues) ? draft.cues : [], future: [] });
          setWaveformPeaks(Array.isArray(draft.waveformPeaks) ? draft.waveformPeaks : []);
          setThumbnailDataUrl(draft.thumbnailDataUrl);
          thumbnailCapturedRef.current = draft.thumbnailDataUrl ? handoff?.projectId ?? "" : "";
          setExportMeta({
            exportStatus: draft.exportStatus ?? "none",
            lastExportedAt: draft.lastExportedAt,
            lastExportedFileName: draft.lastExportedFileName,
            hasUnexportedChanges: draft.hasUnexportedChanges ?? false,
          });
          if ((draft.exportStatus ?? "none") === "exported") {
            exportedFingerprintRef.current = JSON.stringify({
              projectId: handoff?.projectId ?? "legacy-local",
              name: draft.name || handoff?.name || "Untitled project",
              languageCode: draft.languageCode,
              mode: draft.mode,
              wordsPerLine: draft.wordsPerLine,
              keyterms: draft.keyterms || "",
              addBom: Boolean(draft.addBom),
              captionSettings: draft.captionSettings ?? DEFAULT_CAPTION_SETTINGS,
              cues: Array.isArray(draft.cues) ? draft.cues : [],
              transcriptItems: Array.isArray(draft.transcriptItems) ? draft.transcriptItems : [],
              transcriptMeta: draft.transcriptMeta ?? null,
              styleCache: (draft.styleCache ?? {}) as StyleCache,
              waveformPeaks: Array.isArray(draft.waveformPeaks) ? draft.waveformPeaks : [],
              fileName: draft.fileName,
              durationSec: draft.durationSec,
              thumbnailDataUrl: draft.thumbnailDataUrl,
            });
          }
          if (draft.lastSavedAt) {
            setSaveStatus("saved");
          }
          setPhase(draft.cues?.length ? "done" : "idle");
        } else if (handoff?.projectId) {
          // Do not accidentally show another project's legacy/global captions.
          setProjectName(handoff.name || "Untitled project");
          setLanguageCode("unknown");
          setMode("transcribe");
          setWordsPerLine(3);
          prevWordsPerLine.current = 3;
          setKeyterms("");
          setAddBom(false);
          setCaptionSettings(DEFAULT_CAPTION_SETTINGS);
          setTranscriptMeta(null);
          lastItemsRef.current = [];
          styleCacheRef.current = {};
          syncStyleCacheKeys();
          setHistory({ past: [], present: [], future: [] });
          setWaveformPeaks([]);
          setThumbnailDataUrl(undefined);
          thumbnailCapturedRef.current = "";
          setExportMeta({ exportStatus: "none", hasUnexportedChanges: false });
          setPhase("idle");
        }

        // Show the editor immediately; load the heavy media blob in the background.
        if (!cancelled && (draft || handoff?.projectId)) setIsRestoring(false);

        const stored = await loadMediaSelection(handoff?.projectId);
        if (cancelled) return;

        if (!stored) {
          if (handoff?.projectId) {
            setError("The original media file could not be found in local storage. Your saved captions are safe - relink the original media file to continue.");
          } else if (initialSession?.cues.length) {
            setError("Your previous caption session was found, but its media file is missing from local storage.");
          }
          return;
        }

        // The legacy "current" media key can belong to a different project.
        // Never attach it to this project unless its filename matches the handoff/draft.
        const expectedFileName = draft?.fileName || handoff?.fileName;
        if (expectedFileName && stored.name !== expectedFileName) {
          setError("The media stored for this project does not match its saved project record. Your captions have been kept safe; please reopen the correct project from My Projects.");
          return;
        }

        if (!(stored.blob instanceof Blob)) {
          throw new Error("The saved media record is incomplete. Your project draft has been kept safe.");
        }

        const file = new File([stored.blob], stored.name, { type: stored.type || stored.blob.type || "application/octet-stream" });
        const url = URL.createObjectURL(file);
        objectUrl.current = url;
        setSelection({ file, url, durationSec: stored.durationSec, kind: stored.kind });

        if (!handoff) {
          // Legacy local session without a project handoff.
          const legacyProject: ProjectHandoff = {
            projectId: "legacy-local",
            projectType: "upload",
            name: stored.name.replace(/\.[^.]+$/, "") || stored.name,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            fileName: stored.name,
            mediaKind: stored.kind,
            durationSec: stored.durationSec,
          };
          setProject(legacyProject);
          setProjectName(legacyProject.name);
        }
        setError(null);
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Could not restore this project. Your saved project data has not been intentionally cleared.");
        }
      } finally {
        if (!cancelled) setIsRestoring(false);
      }
    };

    void restoreProject();

    return () => {
      cancelled = true;
    };
  }, [initialSession, syncStyleCacheKeys]);

  const releaseObjectUrl = useCallback(() => {
    if (objectUrl.current) {
      URL.revokeObjectURL(objectUrl.current);
      objectUrl.current = null;
    }
  }, []);

  useEffect(() => () => {
    abortRef.current?.abort();
    releaseObjectUrl();
  }, [releaseObjectUrl]);

  useEffect(() => {
    const el = mediaRef.current;
    if (!el) return;
    const sync = () => setPlayheadSec((prev) => (Math.abs(prev - el.currentTime) < 0.01 ? prev : el.currentTime));
    el.addEventListener("timeupdate", sync);
    el.addEventListener("seeked", sync);
    el.addEventListener("loadedmetadata", sync);
    let raf = 0;
    const tick = () => {
      sync();
      raf = !el.paused && !el.ended ? requestAnimationFrame(tick) : 0;
    };
    const onPlay = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };
    el.addEventListener("play", onPlay);
    el.addEventListener("playing", onPlay);
    sync();
    return () => {
      el.removeEventListener("timeupdate", sync);
      el.removeEventListener("seeked", sync);
      el.removeEventListener("loadedmetadata", sync);
      el.removeEventListener("play", onPlay);
      el.removeEventListener("playing", onPlay);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [selection?.url]);

  // Capture a persistent thumbnail once per project (used by Dashboard Recent Projects).
  useEffect(() => {
    if (!selection || selection.kind !== "video") return;
    const projectId = project?.projectId ?? "legacy-local";
    if (!projectId) return;
    if (thumbnailDataUrl && thumbnailCapturedRef.current === projectId) return;
    if (thumbnailCapturedRef.current === projectId) return;

    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "metadata";
    video.crossOrigin = "anonymous";
    video.src = selection.url;

    let cancelled = false;
    const cleanup = () => {
      video.removeEventListener("loadeddata", onLoaded);
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
    const capture = () => {
      if (cancelled) return;
      try {
        const w = video.videoWidth || 0;
        const h = video.videoHeight || 0;
        if (!w || !h) return;
        const maxW = 360;
        const scale = Math.min(1, maxW / w);
        const cw = Math.max(1, Math.round(w * scale));
        const ch = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement("canvas");
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(video, 0, 0, cw, ch);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
        if (dataUrl && dataUrl.startsWith("data:image/")) {
          thumbnailCapturedRef.current = projectId;
          setThumbnailDataUrl(dataUrl);
        }
      } catch {
        // Ignore capture failures (e.g. CORS/sample URL).
      } finally {
        cleanup();
      }
    };
    const onSeeked = () => capture();
    const onLoaded = () => {
      try {
        const target = Math.min(0.1, Math.max(0, (video.duration || 1) - 0.05));
        // If seeking is needed, wait for seeked; otherwise capture now.
        if (Math.abs(video.currentTime - target) < 0.01) capture();
        else {
          video.currentTime = target;
        }
      } catch {
        capture();
      }
    };
    const onError = () => cleanup();
    video.addEventListener("loadeddata", onLoaded);
    video.addEventListener("seeked", onSeeked);
    video.addEventListener("error", onError);

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [selection, project?.projectId, thumbnailDataUrl]);

  const handleRelinkMedia = useCallback(async (file: File) => {
    const projectId = project?.projectId;
    if (!projectId) return;
    const kind = getMediaKind(file);
    if (!kind) {
      setError("Please select a supported video or audio file.");
      return;
    }
    setError(null);
    try {
      const durationSec = await readMediaDuration(file, kind);
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
      const url = URL.createObjectURL(file);
      objectUrl.current = url;
      setSelection({ file, url, durationSec, kind });
      await saveMediaSelection({ name: file.name, type: file.type, blob: file, durationSec, kind }, projectId);
      setProject((current) => {
        if (!current) return current;
        const next = { ...current, fileName: file.name, mediaKind: kind, durationSec, updatedAt: new Date().toISOString() };
        writeActiveProject(next);
        touchProject(next);
        return next;
      });
      setProjectName((current) => current || file.name.replace(/\.[^.]+$/, "") || "Untitled project");
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not relink this media file.");
    }
  }, [project?.projectId]);



  const handleRemove = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    retryRef.current = null;
    progressRef.current = null;
    releaseObjectUrl();
    setSelection(null);
    setProgress(null);
    setPhase("idle");
    setError(null);
    setHistory({ past: [], present: [], future: [] });
    lastItemsRef.current = [];
    setTranscriptMeta(null);
    styleCacheRef.current = {};
    syncStyleCacheKeys();
    // Leave draft/media intact so the project can be resumed later.
    clearActiveProject();
    setProject(null);
  }, [releaseObjectUrl, syncStyleCacheKeys]);

  const busy = phase === "extracting" || phase === "transcribing" || phase === "building";

  const commitCues = useCallback((next: Cue[] | ((current: Cue[]) => Cue[])) => {
    setHistory((current) => {
      const value = typeof next === "function" ? next(current.present) : next;
      return { past: [...current.past.slice(-49), current.present], present: value, future: [] };
    });
  }, []);

  const previewCues = useCallback((next: Cue[] | ((current: Cue[]) => Cue[])) => {
    setHistory((current) => {
      const value = typeof next === "function" ? next(current.present) : next;
      return { ...current, present: value };
    });
  }, []);

  const handleModeChange = useCallback((nextMode: TranscribeMode) => {
    if (nextMode === mode) return;
    // Save current style's result before switching.
    if (selection && lastItemsRef.current.length > 0) {
      const currentKey = styleCacheKey(selection.file.name, languageCode, mode);
      styleCacheRef.current[currentKey] = { items: lastItemsRef.current, cues, wordsPerLine };
      syncStyleCacheKeys();
    }
    setMode(nextMode);
    setError(null);
    if (!selection) return;
    const nextKey = styleCacheKey(selection.file.name, languageCode, nextMode);
    const cached = styleCacheRef.current[nextKey];
    if (cached && cached.items.length > 0) {
      lastItemsRef.current = cached.items;
      setTranscriptMeta({ fileName: selection.file.name, mode: nextMode, languageCode });
      const nextWordsPerLine = cached.wordsPerLine ?? wordsPerLine;
      prevWordsPerLine.current = nextWordsPerLine;
      setWordsPerLine(nextWordsPerLine);
      const built = cached.cues.length > 0
        ? cached.cues
        : buildCues(cached.items, nextMode === "translate" ? "segment" : "word", { wordsPerLine: nextWordsPerLine });
      commitCues(built);
      setPhase("done");
    } else {
      // No cached result for this style yet.
      lastItemsRef.current = [];
      setTranscriptMeta({ fileName: selection.file.name, mode: nextMode, languageCode });
      commitCues([]);
      setPhase("idle");
    }
  }, [mode, selection, languageCode, cues, wordsPerLine, commitCues, syncStyleCacheKeys]);

  useEffect(() => {
    let mounted = true;
    void fetchCredits().then((v) => { if (mounted && v) setCreditsRemaining(v.remaining); });
    const onCredits = (e: Event) => {
      const d = (e as CustomEvent<{ remaining: number }>).detail;
      if (d && typeof d.remaining === "number") setCreditsRemaining(d.remaining);
    };
    window.addEventListener("captionstudio:credits", onCredits);
    return () => { mounted = false; window.removeEventListener("captionstudio:credits", onCredits); };
  }, []);

  const handleGenerate = useCallback(async (force = false) => {
    const isBusy = phase === "extracting" || phase === "transcribing" || phase === "building";
    if (!selection || isBusy) return;
    if (isSampleProject) {
      const key = styleCacheKey(selection.file.name, languageCode, mode);
      const cached = styleCacheRef.current[key];
      if (cached && cached.items.length > 0) {
        lastItemsRef.current = cached.items;
        setTranscriptMeta({ fileName: selection.file.name, mode, languageCode });
        const nextWordsPerLine = cached.wordsPerLine ?? wordsPerLine;
        prevWordsPerLine.current = nextWordsPerLine;
        setWordsPerLine(nextWordsPerLine);
        const built = cached.cues.length > 0
          ? cached.cues
          : buildCues(cached.items, mode === "translate" ? "segment" : "word", { wordsPerLine: nextWordsPerLine });
        commitCues(built);
        setPhase("done");
        setError(null);
        return;
      }
      // No cached result for this style on a sample: do not call the transcription API.
      setError("This sample has no pre-generated captions for this style. Pick a sample style or upload your own video.");
      return;
    }

    const key = styleCacheKey(selection.file.name, languageCode, mode);
    const cached = styleCacheRef.current[key];
    if (!force && cached && cached.items.length > 0) {
      lastItemsRef.current = cached.items;
      setTranscriptMeta({ fileName: selection.file.name, mode, languageCode });
      const nextWordsPerLine = cached.wordsPerLine ?? wordsPerLine;
      prevWordsPerLine.current = nextWordsPerLine;
      setWordsPerLine(nextWordsPerLine);
      const built = cached.cues.length > 0
        ? cached.cues
        : buildCues(cached.items, mode === "translate" ? "segment" : "word", { wordsPerLine: nextWordsPerLine });
      commitCues(built);
      setPhase("done");
      setError(null);
      return;
    }

    // Reuse existing transcription (no API call) when we already have it for this file/mode/language.
    const canReuse =
      !force &&
      lastItemsRef.current.length > 0 &&
      transcriptMeta?.fileName === selection.file.name &&
      transcriptMeta?.mode === mode &&
      transcriptMeta?.languageCode === languageCode;
    if (canReuse) {
      const built = buildCues(lastItemsRef.current, mode === "translate" ? "segment" : "word", { wordsPerLine });
      styleCacheRef.current[key] = { items: lastItemsRef.current, cues: built, wordsPerLine };
      syncStyleCacheKeys();
      commitCues(built);
      setPhase("done");
      setError(null);
      return;
    }

    setError(null);
    setHistory({ past: [], present: [], future: [] });
    lastItemsRef.current = [];
    const controller = new AbortController();
    abortRef.current = controller;
    setPhase("extracting");
    progressRef.current = null;
    setProgress(null);

    let generationReservationId: string | null = null;
    try {
      const { chunks, peaks } = await prepareAudioChunks(selection.file);
      setWaveformPeaks(peaks);
      if (controller.signal.aborted) return;

      const reserve = await reserveGenerationCredit();
      if (!reserve.ok) {
        dispatchCreditsUpdate(reserve.credits);
        setError(reserve.error || "You've used all 3 free caption generations.");
        setPhase("idle");
        return;
      }
      generationReservationId = reserve.reservationId;
      dispatchCreditsUpdate(reserve.credits);

      setPhase("transcribing");
      const result = await orchestrateTranscription({
        file: selection.file,
        chunks,
        languageCode,
        mode,
        keyterms: keyterms.split(",").map((term) => term.trim()).filter(Boolean).slice(0, 50),
        generationId: generationReservationId,
        signal: controller.signal,
        onProgress: (value) => {
          progressRef.current = value;
          setProgress(value);
          lastItemsRef.current = value.items;
          const built = buildCues(value.items, mode === "translate" ? "segment" : "word", { wordsPerLine });
          setHistory((current) => ({ ...current, present: built }));
        },
      });

      if (controller.signal.aborted) {
        const refunded = await releaseGenerationCredit(generationReservationId);
        dispatchCreditsUpdate(refunded);
        return;
      }

      setPhase("building");
      lastItemsRef.current = result.items;
      setTranscriptMeta({ fileName: selection.file.name, mode, languageCode });
      const built = buildCues(result.items, mode === "translate" ? "segment" : "word", { wordsPerLine });
      commitCues(built);
      styleCacheRef.current[styleCacheKey(selection.file.name, languageCode, mode)] = { items: result.items, cues: built, wordsPerLine };
      retryRef.current = result.retryChunk;

      const failed = result.chunks.filter((chunk) => chunk.status === "error").length;
      const succeeded = result.chunks.some((chunk) => chunk.status === "done");
      if (!succeeded && failed > 0) {
        const refunded = await releaseGenerationCredit(generationReservationId);
        dispatchCreditsUpdate(refunded);
        const firstError = result.chunks.find((chunk) => chunk.status === "error" && chunk.error)?.error;
        setError(firstError ? `Caption generation failed: ${firstError} (Your free generation was restored.)` : "Caption generation failed. Your free generation was restored. Please try again.");
        setPhase("idle");
        return;
      }

      const committed = await commitGenerationCredit(generationReservationId);
      dispatchCreditsUpdate(committed);

      if (failed > 0) {
        setError(
          `${failed} part${failed === 1 ? "" : "s"} could not be transcribed. Retry ${failed === 1 ? "it" : "them"} below.`,
        );
      }
      setPhase("done");
    } catch (cause) {
      if ((cause as Error).name === "AbortError" || controller.signal.aborted) {
        if (generationReservationId) {
          const refunded = await releaseGenerationCredit(generationReservationId);
          dispatchCreditsUpdate(refunded);
        }
        return;
      }
      if (generationReservationId) {
        const refunded = await releaseGenerationCredit(generationReservationId);
        dispatchCreditsUpdate(refunded);
      }
      setError(cause instanceof Error ? cause.message : "Could not generate subtitles. Try again.");
      setPhase("idle");
    }
  }, [selection, languageCode, mode, keyterms, wordsPerLine, commitCues, isSampleProject, phase, syncStyleCacheKeys, transcriptMeta?.fileName, transcriptMeta?.languageCode, transcriptMeta?.mode]);

  const handleRetryChunk = useCallback(async (chunkIndex: number) => {
    if (!retryRef.current || isSampleProject) return;
    setError(null);
    await retryRef.current(chunkIndex);
    const latest = progressRef.current;
    if (latest) {
      const built = buildCues(latest.items, mode === "translate" ? "segment" : "word", { wordsPerLine });
      commitCues(built);
      if (selection) {
        styleCacheRef.current[styleCacheKey(selection.file.name, languageCode, mode)] = { items: latest.items, cues: built, wordsPerLine };
        syncStyleCacheKeys();
      }
      if (latest.failedChunks > 0) {
        setError(
          `${latest.failedChunks} part${latest.failedChunks === 1 ? "" : "s"} still need${latest.failedChunks === 1 ? "s" : ""} attention. Retry ${latest.failedChunks === 1 ? "it" : "them"} below.`,
        );
      }
    }
  }, [mode, wordsPerLine, commitCues, selection, languageCode, isSampleProject, syncStyleCacheKeys]);

  const handleEdit = useCallback(
    (id: string, patch: Partial<Cue>) => {
      commitCues((current) =>
        current.map((cue) => (cue.id === id ? applyCuePatch(cue, patch) : cue)),
      );
    },
    [commitCues],
  );

  const handleEditPreview = useCallback(
    (id: string, patch: Partial<Cue>) => {
      previewCues((current) =>
        current.map((cue) => (cue.id === id ? applyCuePatch(cue, patch) : cue)),
      );
    },
    [previewCues],
  );

  const handleSelectCue = useCallback((id: string) => {
    const cue = cues.find((item) => item.id === id);
    if (!cue || !mediaRef.current) return;
    mediaRef.current.pause();
    mediaRef.current.currentTime = cue.start;
    setPlayheadSec(cue.start);
  }, [cues]);

  const beginEditCue = useCallback((cue: Cue) => {
    // Save any other row being edited first.
    if (editingCueId && editingCueId !== cue.id && !editCommitRef.current) {
      handleEdit(editingCueId, { text: editingDraftRef.current });
    }
    editCommitRef.current = false;
    mediaRef.current?.pause();
    setEditingCueId(cue.id);
    setEditingDraft(cue.text);
    editingDraftRef.current = cue.text;
  }, [editingCueId, handleEdit]);

  const cancelEditCue = useCallback(() => {
    editCommitRef.current = true;
    setEditingCueId(null);
    setEditingDraft("");
    editingDraftRef.current = "";
  }, []);

  const saveEditCue = useCallback((id: string, text: string) => {
    if (editCommitRef.current) return;
    editCommitRef.current = true;
    handleEdit(id, { text });
    setEditingCueId(null);
    setEditingDraft("");
    editingDraftRef.current = "";
  }, [handleEdit]);

  const handleSplit = useCallback((id: string) => commitCues((current) => splitCue(current, id)), [commitCues]);
  const handleMerge = useCallback((id: string) => commitCues((current) => mergeCueWithNext(current, id)), [commitCues]);
  const handleDelete = useCallback(
    (id: string) => commitCues((current) => current.filter((cue) => cue.id !== id)),
    [commitCues],
  );

  const handlePlayPause = useCallback(() => {
    const el = mediaRef.current;
    if (!el) return;
    if (el.paused) void el.play();
    else el.pause();
  }, []);

  const handleSeek = useCallback((timeSec: number) => {
    const el = mediaRef.current;
    if (!el) return;
    el.currentTime = Math.max(0, timeSec);
    setPlayheadSec(el.currentTime);
  }, []);

  const handleAddCue = useCallback(() => {
    const t = mediaRef.current?.currentTime ?? playheadSec;
    const last = cues[cues.length - 1];
    const start = last && t < last.end ? last.end : t;
    const end = start + 1.5;
    const id = `cue-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    commitCues((current) => [...current, { id, start, end, text: "New caption" }]);
  }, [cues, commitCues, playheadSec]);

  const activeCueId = useMemo(() => {
    if (cues.length === 0) return null;
    const t = playheadSec;
    const match =
      cues.find((cue) => t >= cue.start && t < cue.end) ??
      (t >= cues[cues.length - 1].end ? cues[cues.length - 1] : undefined) ??
      cues.find((cue) => t >= cue.start && t <= cue.end);
    return match?.id ?? null;
  }, [playheadSec, cues]);

  const handleSplitAtPlayhead = useCallback(() => {
    const t = mediaRef.current?.currentTime ?? playheadSec;
    const target = cues.find((c) => t > c.start + 0.05 && t < c.end - 0.05);
    if (target) handleSplit(target.id);
  }, [cues, handleSplit, playheadSec]);
  const handleNudge = useCallback(
    (id: string, delta: number) => commitCues((current) => nudgeCue(current, id, delta)),
    [commitCues],
  );
  const handleMove = useCallback(
    (id: string, direction: -1 | 1) => commitCues((current) => moveCue(current, id, direction)),
    [commitCues],
  );

  const handleUndo = useCallback(() => {
    setHistory((current) => {
      if (current.past.length === 0) return current;
      const previous = current.past[current.past.length - 1];
      return {
        past: current.past.slice(0, -1),
        present: previous,
        future: [current.present, ...current.future],
      };
    });
  }, []);

  const handleRedo = useCallback(() => {
    setHistory((current) => {
      if (current.future.length === 0) return current;
      const next = current.future[0];
      return {
        past: [...current.past, current.present],
        present: next,
        future: current.future.slice(1),
      };
    });
  }, []);

  const resolveCaptionFontFamily = useCallback((font: (typeof captionSettings)["font"]) => {
    if (typeof document === "undefined") return CAPTION_FONT_STACK[font];
    const probe = document.createElement("span");
    probe.style.position = "absolute";
    probe.style.visibility = "hidden";
    probe.style.fontFamily = CAPTION_FONT_STACK[font];
    probe.textContent = "Aaà°…à°†";
    document.body.appendChild(probe);
    const resolved = getComputedStyle(probe).fontFamily;
    probe.remove();
    return resolved || CAPTION_FONT_STACK[font];
  }, []);

  const handleImportImages = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setImageImportError(null);
    const next: StoredImageRecord[] = [];
    for (const file of Array.from(files)) {
      try {
        const asset = await readImageAsset(file);
        const rec: StoredImageRecord = { id: (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : "img_" + Date.now()), createdAt: new Date().toISOString(), ...asset };
        await saveImageRecord(rec);
        next.push(rec);
      } catch (e) { setImageImportError(e instanceof Error ? e.message : "Could not import image."); }
    }
    if (next.length > 0) {
      setImportedImages((cur) => [...next, ...cur]);
      setCaptionSettings((cur) => ({ ...cur, background: { type: "image", assetId: next[0].id, opacity: 1 } }));
    }
    if (imageFileInputRef.current) imageFileInputRef.current.value = "";
  }, []);

  const getEffectiveCues = useCallback(() => {
    const base = cuesRef.current;
    if (!editingCueId) return base;
    const text = editingDraftRef.current;
    return base.map((cue) => (cue.id === editingCueId ? { ...cue, text } : cue));
  }, [editingCueId]);

  const handleExport = useCallback(
    (format: "srt" | "vtt") => {
      downloadCueFile(getEffectiveCues(), format, addBom, selection?.file.name);
    },
    [getEffectiveCues, addBom, selection],
  );



  const exportAbortRef = useRef<AbortController | null>(null);

  const handleCancelExport = useCallback(() => {
    exportAbortRef.current?.abort();
  }, []);

  const handleDownloadVideo = useCallback(async () => {
    if (!selection || selection.kind !== "video") return;
    const media = mediaRef.current;
    if (!(media instanceof HTMLVideoElement)) return;
    const exportCues = getEffectiveCues();
    const exportCaptionSettings = captionSettingsRef.current;
    // Commit any in-progress text edit so editor state matches the exported result.
    if (editingCueId) {
      handleEdit(editingCueId, { text: editingDraftRef.current });
      setEditingCueId(null);
      setEditingDraft("");
      editingDraftRef.current = "";
    }
    const controller = new AbortController();
    exportAbortRef.current = controller;
    setIsExportingVideo(true);
    setExportProgress(0);
    setError(null);
    try {
      const resolvedFontFamily = resolveCaptionFontFamily(exportCaptionSettings.font);
      const sampleText = exportCues.map((c) => c.text).join(" ").slice(0, 200) || "Sample Telugu English";
      const preset = getCaptionStylePreset(exportCaptionSettings.captionStyle);
      const fontPx = Math.max(10, Math.round(exportCaptionSettings.fontSize * 0.0022 * (media.videoWidth || 1280)));
      const weight = preset.weight ?? 700;
      if (typeof document !== "undefined" && "fonts" in document) {
        const fontLoads: Promise<unknown>[] = [
          document.fonts.load(`${weight} ${fontPx}px ${resolvedFontFamily}`, sampleText),
          document.fonts.load(`700 ${fontPx}px ${resolvedFontFamily}`, sampleText),
          document.fonts.load(`400 ${fontPx}px ${resolvedFontFamily}`, sampleText),
        ];
        // Tight Grotesk export must wait for Space Grotesk and an Indic-capable font before drawing.
        if (exportCaptionSettings.captionStyle === "tight-grotesk" || exportCaptionSettings.font === "spaceGrotesk") {
          fontLoads.push(document.fonts.load("600 48px 'Space Grotesk'", sampleText));
          fontLoads.push(document.fonts.load("600 48px 'Hind Guntur'", sampleText));
          fontLoads.push(document.fonts.load("400 48px 'Noto Sans Telugu'", sampleText));
        }
        await Promise.allSettled(fontLoads);
        // Best-effort font preload: some mobile browsers reject font.load() even when fonts render fine.
        // Continue with export and let canvas fall back if needed.
      }
      let exportBackgroundImage: HTMLImageElement | null = null;
      if (exportCaptionSettings.background?.type === "image" && exportCaptionSettings.background.assetId) {
        try {
          const rec = await getImageRecord(exportCaptionSettings.background.assetId);
          if (rec) {
            const blob = new Blob([rec.data], { type: rec.mimeType || "image/png" });
            const url = URL.createObjectURL(blob);
            exportBackgroundImage = await new Promise<HTMLImageElement | null>((resolve) => {
              const img = new Image();
              img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
              img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
              img.src = url;
            });
          }
        } catch {}
      }
      await downloadVideoWithCaptions(media, exportCues, selection.file.name, {
        fontSize: exportCaptionSettings.fontSize,
        box: exportCaptionSettings.box,
        captionStyle: exportCaptionSettings.captionStyle,
        highlightColor: exportCaptionSettings.highlightColor,
        wordHighlight: exportCaptionSettings.wordHighlight,
        animation: exportCaptionSettings.animation,
        fontFamily: resolvedFontFamily,
        textColor: exportCaptionSettings.textColor,
        outlineColor: exportCaptionSettings.outlineColor,
        outlineWidth: exportCaptionSettings.outlineWidth,
        shadowBlur: exportCaptionSettings.shadowBlur,
        shadowColor: exportCaptionSettings.shadowColor,
        shadowOffsetY: exportCaptionSettings.shadowOffsetY,
        background: exportCaptionSettings.background,
        backgroundImage: exportBackgroundImage,
        onProgress: (p) => setExportProgress(Math.round(p)),
        signal: controller.signal,
      });
      const exportedAt = new Date().toISOString();
      exportedFingerprintRef.current = JSON.stringify({
        projectId: project?.projectId ?? "legacy-local",
        name: projectName || selection.file.name.replace(/\.[^.]+$/, "") || "Untitled project",
        languageCode,
        mode,
        wordsPerLine,
        keyterms,
        addBom,
        captionSettings: exportCaptionSettings,
        cues: exportCues,
        transcriptItems: lastItemsRef.current,
        transcriptMeta,
        styleCache: styleCacheRef.current,
        waveformPeaks,
        fileName: selection.file.name,
        durationSec: selection.durationSec,
      });
      setExportMeta({
        exportStatus: "exported",
        lastExportedAt: exportedAt,
        lastExportedFileName: `${selection.file.name.replace(/\.[^.]+$/, "") || "video"} CaptionStudio`,
        hasUnexportedChanges: false,
      });
    } catch (cause) {
      if (!(cause instanceof Error && cause.message === "Export cancelled.")) {
        setError(cause instanceof Error ? cause.message : "Could not export video with captions.");
      }
    } finally {
      exportAbortRef.current = null;
      setIsExportingVideo(false);
      setExportProgress(0);
    }
  }, [selection, getEffectiveCues, editingCueId, handleEdit, resolveCaptionFontFamily, project, projectName, languageCode, mode, wordsPerLine, keyterms, addBom, transcriptMeta, waveformPeaks]);

  const chunkStatuses = useMemo(() => progress?.chunks ?? [], [progress]);

  const progressLabel = useMemo(() => {
    if (phase === "extracting") return "Extracting audio...";
    if (phase === "transcribing") {
      const count = chunkStatuses.filter((c) => c.status === "done").length;
      return `Transcribing part ${Math.min(count + 1, chunkStatuses.length || 1)} of ${chunkStatuses.length || 1}...`;
    }
    if (phase === "building") return "Building subtitles...";
    if (phase === "done") {
      const failed = progress?.failedChunks ?? 0;
      return failed > 0
        ? `Finished with ${failed} failed chunk${failed === 1 ? "" : "s"}`
        : "Done - fine-tune your captions";
    }
    return "Ready when you are";
  }, [phase, chunkStatuses, progress]);

  useEffect(() => {
    if (phase === "extracting" || phase === "transcribing" || phase === "building") return;
    if (prevWordsPerLine.current === wordsPerLine) return; // don't wipe restored/manual edits on mount
    prevWordsPerLine.current = wordsPerLine;
    const items = lastItemsRef.current;
    if (!items.length) return;
    // Local-only rechunk from existing transcript (no API). Does not run on mode/language changes.
    const built = buildCues(items, transcriptMeta?.mode === "translate" ? "segment" : "word", { wordsPerLine });
    setHistory({ past: [], present: built, future: [] });
    if (selection && transcriptMeta) {
      const key = styleCacheKey(selection.file.name, transcriptMeta.languageCode, transcriptMeta.mode);
      styleCacheRef.current[key] = { items, cues: built, wordsPerLine };
      syncStyleCacheKeys();
    }
  }, [wordsPerLine, phase, transcriptMeta, selection, syncStyleCacheKeys]);



  const outputScriptLabel =
    mode === "transcribe" ? "Native" : mode === "codemix" ? "Mixed" : mode === "translit" ? "Roman" : "English";
  const canExportVideo = Boolean(selection?.kind === "video" && cues.length > 0 && !isExportingVideo);
  const hasFailedChunks = chunkStatuses.some((chunk) => chunk.status === "error");



  useEffect(() => {
    if (!activeCueId) return;
    if (editingCueId) return;
    if (Date.now() < userScrollPauseUntilRef.current) return;
    const container = captionListRef.current;
    if (!container) return;
    const activeEl = container.querySelector<HTMLElement>(`[data-cue-id="${CSS.escape(activeCueId)}"]`);
    if (!activeEl) return;
    const focused = document.activeElement;
    if (focused && container.contains(focused) && (focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement)) {
      return;
    }
    // Scroll only inside the captions list container (avoid moving the whole page on mobile).
    const containerRect = container.getBoundingClientRect();
    const elRect = activeEl.getBoundingClientRect();
    const top = elRect.top - containerRect.top + container.scrollTop;
    const targetTop = top - (container.clientHeight - activeEl.clientHeight) / 2;
    container.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" });
  }, [activeCueId, editingCueId]);





  const handleDownloadSampleJson = useCallback(() => {
    const latestCues = getEffectiveCues();
    if (!latestCues.length) return;
    const payload = {
      items: latestCues.map((cue) => ({ text: cue.text, start: cue.start, end: cue.end })),
      cues: latestCues,
      wordsPerLine,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(selection?.file.name.replace(/\.[^.]+$/, "") || "sample")}-captions.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [getEffectiveCues, wordsPerLine, selection]);

  const topBar = (
    <>
      <div className={styles.brand}>
        <Link href="/dashboard" className={styles.brandLink} aria-label="CaptionStudio dashboard">
          <span className={styles.brandMark} aria-hidden="true">
            <Clapperboard size={18} />
          </span>
          <div className={styles.brandText}>
            <span className={styles.brandName}>CaptionStudio</span>
          </div>
        </Link>
        {isSampleProject ? <span className={styles.sampleBadge}>Sample</span> : null}
        {!isSampleProject ? (
          <span className={styles.saveIndicator} aria-live="polite">
            {saveStatus === "saving" ? "Saving..." : saveStatus === "error" ? "Save failed" : saveStatus === "saved" ? "All changes saved" : ""}
            {saveStatus === "error" ? (
              <button type="button" className={styles.saveRetry} onClick={() => { lastSavedFingerprintRef.current = ""; setSaveStatus("idle"); }}>Retry</button>
            ) : null}
          </span>
        ) : null}
        {exportMeta.exportStatus === "exported" && exportMeta.hasUnexportedChanges ? <span className={styles.exportNotice}>New changes not exported</span> : null}
      </div>
      <div className={styles.topActions}>
        <Link href="/dashboard" className={styles.secondaryButton} onClick={() => { window.dispatchEvent(new Event("pagehide")); clearActiveProject(); }}>
          <RotateCcw size={14} aria-hidden="true" /> Dashboard
        </Link>
        {!isSampleProject ? (
          <button type="button" className={`${styles.secondaryButton} ${styles.topGenerateButton}`} disabled={!selection || busy || (creditsRemaining === 0 && !activeStyleCached && !isSampleProject)} onClick={() => void handleGenerate(activeStyleCached)} title={creditsRemaining === 0 && !activeStyleCached && !isSampleProject ? "You've used all 3 free caption generations." : undefined}>
            {busy ? <Loader2 size={14} className={styles.spin} aria-hidden="true" /> : <Sparkles size={14} aria-hidden="true" />}
            {busy ? progressLabel : activeStyleCached ? "Regenerate" : "Generation"}
          </button>
        ) : null}
        <div className={styles.topControl} ref={styleMenuRef} onKeyDown={onStyleMenuKeyDown}>
          <span className={styles.topControlLabel}></span>
          <button
            ref={styleMenuButtonRef}
            type="button"
            className={`${styles.styleDropdownButton} ${busy ? styles.styleDropdownButtonDisabled : ""}`}
            aria-label="Output Style"
            aria-haspopup="listbox"
            aria-expanded={styleMenuOpen}
            disabled={busy}
            onClick={() => (styleMenuOpen ? closeStyleMenu(true) : openStyleMenu())}
          >
            <span className={styles.styleDropdownValue}>
              {OUTPUT_STYLES.find((s) => s.value === mode)?.label ?? "Native"}
              {activeStyleCached ? <Check size={12} className={styles.styleDropdownSavedIcon} aria-label="Saved" /> : null}
            </span>
            <ChevronDown size={14} className={`${styles.styleDropdownChevron} ${styleMenuOpen ? styles.styleDropdownChevronOpen : ""}`} aria-hidden="true" />
          </button>
          {styleMenuOpen ? (
            <div className={styles.styleDropdownPopover} role="listbox" aria-label="Output style options">
              {OUTPUT_STYLES.map((style, index) => {
                const saved = Boolean(selection && styleCacheKeys.includes(styleCacheKey(selection.file.name, languageCode, style.value)));
                const selected = style.value === mode;
                const focused = index === styleMenuIndex;
                return (
                  <button
                    key={style.value}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={`${styles.styleDropdownOption} ${selected ? styles.styleDropdownOptionSelected : ""} ${focused ? styles.styleDropdownOptionFocused : ""}`}
                    onMouseEnter={() => setStyleMenuIndex(index)}
                    onClick={() => selectStyleMode(style.value)}
                  >
                    <span className={styles.styleDropdownOptionText}>
                      <span className={styles.styleDropdownOptionLabel}>{style.label}</span>
                      <span className={styles.styleDropdownOptionNote}>{style.note}</span>
                    </span>
                    <span className={styles.styleDropdownOptionRight}>
                      {saved ? <span className={styles.styleSavedChip}><Check size={11} aria-hidden="true" /> Saved</span> : null}
                      {selected ? <Check size={14} className={styles.styleSelectedCheck} aria-hidden="true" /> : <span className={styles.styleSelectedCheckPlaceholder} />}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
        {process.env.NODE_ENV === "development" ? (
          <button type="button" className={styles.secondaryButton} disabled={!cues.length} onClick={handleDownloadSampleJson} title="Download captions JSON (dev only)">
            <FileDown size={14} aria-hidden="true" /> Sample JSON
          </button>
        ) : null}
        <button type="button" className={styles.secondaryButton} disabled={!cues.length} onClick={() => handleExport("srt")} title="Text and timing only">
          <FileDown size={14} aria-hidden="true" /> Download .SRT
        </button>
        <button type="button" className={styles.secondaryButton} disabled={!cues.length} onClick={() => handleExport("vtt")} title="WebVTT captions (text and timing)">
          <FileDown size={14} aria-hidden="true" /> Download .VTT
        </button>
        <button type="button" className={styles.primaryButton} disabled={!canExportVideo} onClick={() => void handleDownloadVideo()}>
          {isExportingVideo ? <Loader2 size={14} className={styles.spin} aria-hidden="true" /> : <FileDown size={14} aria-hidden="true" />}
          {isExportingVideo ? `Exporting ${exportProgress}%` : "Export"}
        </button>
      </div>
    </>
  );

  const leftPanel = (
    <>
      <div className={`${styles.panelSection} ${styles.captionsSection}`}>
        <div className={`${styles.sectionHead} ${styles.captionHeaderCard}`}>
          <div>
            <p className={styles.sectionTitle}>
              <span>CAPTIONS</span>
              <span className={styles.scriptBadge} title="Current output script">{outputScriptLabel}</span>
            </p>
            <p className={styles.sectionSub}>Edit text and timing</p>
          </div>
        </div>

        <div
          ref={captionListRef}
          className={styles.captionList}
          aria-label="Caption list"
          onWheel={() => {
            userScrollPauseUntilRef.current = Date.now() + 2000;
          }}
          onTouchMove={() => {
            userScrollPauseUntilRef.current = Date.now() + 2000;
          }}
        >
          {isRestoring ? (
            <div className={styles.emptyList}>
              <p className={styles.emptyListTitle}>Restoring captions...</p>
              <p className={styles.emptyListText}>Your saved project is being loaded.</p>
            </div>
          ) : cues.length === 0 ? (
            <div className={styles.emptyList}>
              <p className={styles.emptyListTitle}>No captions yet</p>
              <p className={styles.emptyListText}>Upload a clip and generate subtitles, or they&apos;ll appear here after transcription.</p>
            </div>
          ) : (
            cues.map((cue, index) => {
              const isEditing = editingCueId === cue.id;
              return (
                <div
                  key={cue.id}
                  data-cue-id={cue.id}
                  className={`${styles.captionRow} ${activeCueId === cue.id ? styles.captionRowActive : ""}`}
                  onClick={() => handleSelectCue(cue.id)}
                >
                  <span className={styles.captionTime} aria-label={`Cue ${index + 1} time`}>
                    {formatTime(cue.start)}
                  </span>
                  {isEditing ? (
                    <textarea
                      id={`caption-input-${cue.id}`}
                      className={styles.captionTextInput}
                      rows={1}
                      value={editingDraft}
                      aria-label={`Caption ${index + 1} text`}
                      autoFocus
                      ref={(el) => {
                        if (el) {
                          el.style.height = "0px";
                          el.style.height = `${el.scrollHeight}px`;
                          // place cursor at end
                          const end = el.value.length;
                          el.setSelectionRange(end, end);
                        }
                      }}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(event) => {
                        const next = event.target.value;
                        setEditingDraft(next);
                        editingDraftRef.current = next;
                        event.currentTarget.style.height = "0px";
                        event.currentTarget.style.height = `${event.currentTarget.scrollHeight}px`;
                      }}
                      onBlur={() => saveEditCue(cue.id, editingDraftRef.current)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" && !event.shiftKey) {
                          event.preventDefault();
                          saveEditCue(cue.id, editingDraftRef.current);
                        } else if (event.key === "Escape") {
                          event.preventDefault();
                          cancelEditCue();
                        } else if (event.key === " ") {
                          // Prevent space from toggling video playback while editing.
                          event.stopPropagation();
                        }
                      }}
                    />
                  ) : (
                    <span className={styles.captionText}>
                      {cue.text}
                    </span>
                  )}
                  <button
                    type="button"
                    className={styles.captionEditButton}
                    aria-label={`Edit caption ${index + 1}`}
                    title="Edit caption"
                    onClick={(e) => {
                      e.stopPropagation();
                      beginEditCue(cue);
                    }}
                  >
                    <Pencil size={14} aria-hidden="true" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {(error || busy || hasFailedChunks) && (
        <div className={styles.panelSection}>
          <div className={styles.progressBox} aria-live="polite">
            {busy && <p className={styles.progressLabel}>{progressLabel}</p>}
            {busy && (
              <div className={styles.progressTrack} aria-hidden="true">
                <div
                  className={styles.progressFill}
                  style={{ width: `${progress ? Math.max(4, (progress.completedChunks / Math.max(1, progress.totalChunks)) * 100) : 18}%` }}
                />
              </div>
            )}
            {error && <p className={styles.errorBox} role="alert"><AlertCircle size={14} aria-hidden="true" /> {error}</p>}
            {(busy || hasFailedChunks) && chunkStatuses.map((chunk) => (
              <div key={chunk.chunkIndex} className={styles.chunkRow}>
                <span className={styles.chunkNumber}>#{chunk.chunkIndex + 1}</span>
                <span className={`${styles.chunkStatus} ${styles[`status_${chunk.status}`]}`}>{chunk.status}</span>
                {chunk.status === "error" && !isSampleProject && (
                  <button type="button" className={styles.retryButton} onClick={() => void handleRetryChunk(chunk.chunkIndex)}>
                    <RotateCcw size={12} aria-hidden="true" /> Retry
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );

  const canRelinkMedia = Boolean(project?.projectId) && !selection && Boolean(error && (error.includes("original media file could not be found") || error.includes("media file is missing") || error.includes("does not match its saved project record")));

  const stage = !selection ? (
    <div className={styles.emptyStage}>
      <div className={styles.emptyStageInner}>
        <p className={styles.emptyStageEyebrow}><Sparkles size={12} aria-hidden="true" /> CaptionStudio</p>
        <h2 className={styles.emptyStageTitle}>{canRelinkMedia ? "Relink your media" : "No project loaded"}</h2>
        <p className={styles.emptyStageText}>
          {canRelinkMedia
            ? "Your caption draft is safe. Select the original video/audio file to continue editing this project."
            : "Upload a video or open a sample from the dashboard to start editing captions."}
        </p>
        {canRelinkMedia ? (
          <>
            <input
              ref={relinkInputRef}
              type="file"
              accept="video/*,audio/*,.mp4,.mov,.m4v,.webm,.mkv,.mp3,.wav,.m4a,.aac,.ogg,.oga,.opus,.flac"
              style={{ display: "none" }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.currentTarget.value = "";
                if (file) void handleRelinkMedia(file);
              }}
            />
            <button type="button" className={styles.primaryLinkButton} onClick={() => relinkInputRef.current?.click()}>
              Select original media file
            </button>
            <Link href="/dashboard" className={styles.secondaryButton}>Back to Dashboard</Link>
          </>
        ) : (
          <Link href="/dashboard" className={styles.primaryLinkButton}>Go to Dashboard</Link>
        )}
      </div>
    </div>
  ) : (
    <div className={styles.stageInner}>
      <div style={{ width: "100%", height: "100%", minHeight: 0, display: "flex" }} data-mobile-stage>
        <VideoPreview
          selection={selection}
          onRemove={handleRemove}
          cues={cues}
          captionSettings={captionSettings}
          mediaRef={mediaRef}
          onPlayStateChange={setIsPlaying}
          onTimeUpdate={setPlayheadSec}
          onCaptionBoxChange={(box) => setCaptionSettings((current) => ({ ...current, box: clampCaptionBox(box) }))}
        />
      </div>
    </div>
  );

  const templatesPanel = (
    <>
      <div className={styles.panelSection}>
        <div className={styles.sectionHead}>
          <div>
            <p className={styles.sectionTitle}><Captions size={13} aria-hidden="true" /> Caption templates</p>
            <p className={styles.sectionSub}>Pick a look, then fine-tune it.</p>
          </div>
        </div>
        {(["Clean", "Punchline"] as const).map((group) => {
          const presets = CAPTION_STYLE_PRESETS.filter((p) => p.group === group);
          if (presets.length === 0) return null;
          return (
            <div key={group} className={styles.templateGroup}>
              <p className={styles.templateGroupLabel}>{group}</p>
              <div className={styles.templateGrid}>
                {presets.map((preset) => (
                  <TemplateCard
                    key={preset.id}
                    preset={preset}
                    selected={captionSettings.captionStyle === preset.id}
                    mode={mode}
                    onSelect={(captionStyle) => {
                      const nextPreset = getCaptionStylePreset(captionStyle);
                      setCaptionSettings((current) => ({
                        ...current,
                        captionStyle: nextPreset.id,
                        wordHighlight: true,
                        highlightColor: nextPreset.highlightColor,
                        font: nextPreset.font,
                        animation: nextPreset.animation,
                        // Keep the user's box position/scale. Templates should not move/resize the caption.
                      }));
                      setWordsPerLine(nextPreset.wordsPerLine);
                    }}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );

  const adjustPanel = (
    <>
      <div className={styles.panelSection}>
        <p className={styles.sectionTitle}><SlidersHorizontal size={13} aria-hidden="true" /> Fine tune</p>
        <div className={styles.field}>
          <span>Caption position</span>
          <div className={styles.fontList}>
            {(["top", "middle", "bottom"] as const).map((pos) => {
              const cy = pos === "top" ? 0.15 : pos === "middle" ? 0.5 : 0.78;
              const active = Math.abs(captionSettings.box.cy - cy) < 0.04;
              return (
                <button
                  key={pos}
                  type="button"
                  className={`${styles.fontChip} ${active ? styles.fontChipActive : ""}`}
                  onClick={() => setCaptionSettings((current) => ({ ...current, box: clampCaptionBox({ ...current.box, cy }) }))}
                >
                  {pos[0].toUpperCase() + pos.slice(1)}
                </button>
              );
            })}
            <button
              type="button"
              className={styles.fontChip}
              onClick={() => setCaptionSettings((current) => ({ ...current, box: { ...DEFAULT_CAPTION_BOX } }))}
            >
              Reset
            </button>
          </div>
        </div>

        <label className={styles.field}>
          <span>Animation</span>
          <select value={captionSettings.animation} onChange={(event) => setCaptionSettings((current) => ({ ...current, animation: event.target.value as CaptionAnimation }))}>
            {CAPTION_ANIMATION_OPTIONS.map((option) => (<option key={option.value} value={option.value}>{option.label}</option>))}
          </select>
        </label>
        <label className={styles.field}>
          <span>Active word color</span>
          <input type="color" value={captionSettings.highlightColor} onChange={(event) => setCaptionSettings((current) => ({ ...current, highlightColor: event.target.value }))} />
        </label>
        <label className={styles.checkField}>
          <input type="checkbox" checked={captionSettings.wordHighlight} onChange={(event) => setCaptionSettings((current) => ({ ...current, wordHighlight: event.target.checked }))} />
          <span>Highlight active word</span>
        </label>
        <div className={styles.field}>
          <span>Text color</span>
          <input type="color" value={captionSettings.textColor ?? "#ffffff"} onChange={(e) => setCaptionSettings((cur) => ({ ...cur, textColor: e.target.value }))} />
        </div>

        <div className={styles.field}>
          <span>Outline color</span>
          <input type="color" value={captionSettings.outlineColor ?? "#000000"} onChange={(e) => setCaptionSettings((cur) => ({ ...cur, outlineColor: e.target.value, outlineWidth: (cur.outlineWidth && cur.outlineWidth > 0) ? cur.outlineWidth : 2 }))} />
        </div>

        <div className={styles.field}>
          <span>Outline width <em>{captionSettings.outlineWidth ?? 0}px</em></span>
          <input type="range" min={0} max={10} step={1} value={captionSettings.outlineWidth ?? 0} onChange={(e) => setCaptionSettings((cur) => ({ ...cur, outlineWidth: Number(e.target.value) }))} />
        </div>

        <div className={styles.field}>
          <span>Shadow blur <em>{captionSettings.shadowBlur ?? 0}px</em></span>
          <input type="range" min={0} max={30} step={1} value={captionSettings.shadowBlur ?? 0} onChange={(e) => setCaptionSettings((cur) => ({ ...cur, shadowBlur: Number(e.target.value), shadowColor: cur.shadowColor ?? "rgba(0,0,0,0.6)", shadowOffsetY: cur.shadowOffsetY ?? 2 }))} />
        </div>

        <div className={styles.field}>
          <span>Background</span>
          <div className={styles.fontList}>
            {(["none","solid","gradient","image"] as const).map((t) => (
              <button
                key={t}
                type="button"
                className={`${styles.fontChip} ${(captionSettings.background?.type ?? "none") === t ? styles.fontChipActive : ""}`}
                onClick={() => setCaptionSettings((cur) => ({
                  ...cur,
                  background:
                    t === "none" ? { type: "none" } :
                    t === "solid" ? { type: "solid", color: cur.background?.type === "solid" ? cur.background.color : "#000000" } :
                    t === "gradient" ? { type: "gradient", colors: cur.background?.type === "gradient" ? cur.background.colors : ["#111827", "#d4af37"] } :
                    { type: "image", assetId: cur.background?.type === "image" ? cur.background.assetId : (importedImages[0]?.id ?? ""), opacity: 1 }
                }))}
              >
                {t[0].toUpperCase() + t.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {captionSettings.background?.type === "solid" ? (
          <div className={styles.field}>
            <span>Background color</span>
            <input type="color" value={captionSettings.background.color} onChange={(e) => setCaptionSettings((cur) => ({ ...cur, background: { type: "solid", color: e.target.value } }))} />
          </div>
        ) : null}

        {captionSettings.background?.type === "gradient" ? (
          <>
            <div className={styles.field}>
              <span>Gradient colors</span>
              <div style={{ display: "flex", gap: 8, minWidth: 0 }}>
                <input type="color" style={{ flex: 1, minWidth: 0 }} value={captionSettings.background.colors[0]} onChange={(e) => setCaptionSettings((cur) => ({ ...cur, background: { type: "gradient", colors: [e.target.value, cur.background?.type === "gradient" ? cur.background.colors[1] : "#d4af37"], angleDeg: cur.background?.type === "gradient" ? cur.background.angleDeg : 135 } }))} />
                <input type="color" style={{ flex: 1, minWidth: 0 }} value={captionSettings.background.colors[1]} onChange={(e) => setCaptionSettings((cur) => ({ ...cur, background: { type: "gradient", colors: [cur.background?.type === "gradient" ? cur.background.colors[0] : "#111827", e.target.value], angleDeg: cur.background?.type === "gradient" ? cur.background.angleDeg : 135 } }))} />
              </div>
            </div>
            <div className={styles.field}>
              <span>Gradient direction <em>{captionSettings.background.angleDeg ?? 135}°</em></span>
              <input type="range" min={0} max={360} step={5} value={captionSettings.background.angleDeg ?? 135} onChange={(e) => setCaptionSettings((cur) => ({ ...cur, background: { type: "gradient", colors: cur.background?.type === "gradient" ? cur.background.colors : ["#111827", "#d4af37"], angleDeg: Number(e.target.value) } }))} />
            </div>
          </>
        ) : null}

        {captionSettings.background?.type === "image" ? (
          <div className={styles.field}>
            <span>Background image</span>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <button type="button" className={styles.secondaryBtn} onClick={() => imageFileInputRef.current?.click()}>Upload image</button>
              <input ref={imageFileInputRef} type="file" accept={IMAGE_ACCEPT} style={{ display: "none" }} onChange={(e) => void handleImportImages(e.target.files)} />
            </div>
            {importedImages.length > 0 ? (
              <div className={styles.fontList} style={{ marginTop: 8 }}>
                {importedImages.map((img) => (
                  <button key={img.id} type="button" className={`${styles.fontChip} ${captionSettings.background?.type === "image" && captionSettings.background.assetId === img.id ? styles.fontChipActive : ""}`} onClick={() => setCaptionSettings((cur) => ({ ...cur, background: { type: "image", assetId: img.id, opacity: 1 } }))}>
                    {img.name}
                  </button>
                ))}
              </div>
            ) : <p className={styles.styleNote}>No background image selected yet.</p>}
            {imageImportError ? <p className={styles.styleNote} style={{ color: "#f59e7b" }}>{imageImportError}</p> : null}
          </div>
        ) : null}
        <p className={styles.styleNote}>Styles apply instantly to preview and export.</p>
      </div>
    </>
  );

  const fontsPanel = (
    <>
      <div className={styles.panelSection}>
        <div className={styles.sectionHead}>
          <div>
            <p className={styles.sectionTitle}>Fonts</p>
            <p className={styles.sectionSub}>Available caption fonts.</p>
          </div>
        </div>
        <div className={styles.fontList}>
          {CAPTION_FONT_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={`${styles.fontChip} ${captionSettings.font === option.value ? styles.fontChipActive : ""}`}
              onClick={() => setCaptionSettings((current) => ({ ...current, font: option.value as CaptionFont }))}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
    </>
  );

  const rightPanel = (
    <>
      {templatesPanel}
      {adjustPanel}
      {fontsPanel}
    </>
  );

  const bottomPanel = (
    <div className={styles.timelineShell}>
      <div className={styles.timelineBody}>
        {!selection && cues.length === 0 ? (
          <div className={styles.emptyTimeline}>Upload a clip to see the timeline.</div>
        ) : (
          <Timeline
            cues={cues}
            activeCueId={activeCueId}
            currentTime={playheadSec}
            durationSec={selection?.durationSec ?? (cues[cues.length - 1]?.end ?? 0)}
            waveformPeaks={waveformPeaks}
            canUndo={history.past.length > 0}
            canRedo={history.future.length > 0}
            isPlaying={isPlaying}
            mediaUrl={selection?.url}
            onSelect={handleSelectCue}
            onEdit={handleEdit}
            onEditPreview={handleEditPreview}
            onSplit={handleSplit}
            onSplitAtPlayhead={handleSplitAtPlayhead}
            onMerge={handleMerge}
            onDelete={handleDelete}
            onNudge={handleNudge}
            onMove={handleMove}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onSeek={handleSeek}
            onAddCue={handleAddCue}
            onPlayPause={handlePlayPause}
          />
        )}
      </div>
    </div>
  );

  if (isRestoring) return <StudioLoadingShell />;

  const mobileStyleOptions = [
    { value: "transcribe", label: "Native script", example: "వీడియో చాలా బాగుంది" },
    { value: "codemix", label: "Mixed", example: "Video చాలా బాగుంది" },
    { value: "translit", label: "Roman script", example: "Video chala bagundi" },
    { value: "translate", label: "English", example: "The video is very good" },
  ];

  const mobilePreview = (
    <div style={{ width: "100%", height: "100%", minHeight: 0, display: "flex" }} data-mobile-stage>
      <VideoPreview
        selection={selection}
        onRemove={handleRemove}
        cues={cues}
        captionSettings={captionSettings}
        mediaRef={mediaRef}
        onPlayStateChange={setIsPlaying}
        onTimeUpdate={setPlayheadSec}
        onCaptionBoxChange={(box) => setCaptionSettings((current) => ({ ...current, box: clampCaptionBox(box) }))}
        showControls={false}
        onCaptionDoubleTap={() => { if (activeCueId) handleSelectCue(activeCueId); setCaptionEditSignal((n) => n + 1); }}
      />
    </div>
  );

  const editorDuration = selection?.durationSec ?? (cues[cues.length - 1]?.end ?? 0);

  if (isMobile) {
    return (
      <>
        <div style={isExportingVideo ? { filter: "blur(6px)", pointerEvents: "none", userSelect: "none" } : undefined}>
          <MobileEditor
            onBack={() => { window.dispatchEvent(new Event("pagehide")); clearActiveProject(); window.location.assign("/dashboard"); }}
            canExport={canExportVideo}
            isExporting={isExportingVideo}
            exportProgress={exportProgress}
            onExport={() => void handleDownloadVideo()}
            styleValue={mode}
            styleOptions={mobileStyleOptions}
            onStyleChange={(value) => handleModeChange(value as TranscribeMode)}
            styleDisabled={busy}
            preview={mobilePreview}
            mediaRef={mediaRef}
            isPlaying={isPlaying}
            canPlay={Boolean(selection)}
            playheadSec={playheadSec}
            durationSec={editorDuration}
            onTogglePlay={handlePlayPause}
            onSeek={handleSeek}
            canUndo={history.past.length > 0}
            canRedo={history.future.length > 0}
            onUndo={handleUndo}
            onRedo={handleRedo}
            cues={cues}
            activeCueId={activeCueId}
            onSelectCue={handleSelectCue}
            onEditCue={(id) => { handleSelectCue(id); }}
            captionEditSignal={captionEditSignal}
            onGenerate={() => void handleGenerate(activeStyleCached)}
            canGenerate={Boolean(selection) && !busy && (creditsRemaining !== 0 || activeStyleCached || isSampleProject)}
            generating={busy}
            generateLabel={busy ? "Working" : activeStyleCached ? "Regenerate" : "Generate"}
            error={error}
            progressLabel={busy ? progressLabel : null}
            showProgress={busy}
            progressPercent={progress ? Math.max(4, (progress.completedChunks / Math.max(1, progress.totalChunks)) * 100) : (busy ? 18 : 0)}
            captionsPanel={leftPanel}
            templatesPanel={templatesPanel}
            adjustPanel={adjustPanel}
            fontsPanel={fontsPanel}
          />
        </div>
        {isExportingVideo ? (
          <div className={styles.exportModalOverlay} role="dialog" aria-modal="true" aria-label="Exporting video">
            <div className={styles.exportModal}>
              <p className={styles.exportModalEyebrow}>Export</p>
              <h2 className={styles.exportModalTitle}>Rendering your video</h2>
              <p className={styles.exportModalStatus} aria-live="polite">
                {exportProgress > 0 ? `Exporting... ${exportProgress}%` : "Preparing... 0%"}
              </p>
              <div className={styles.halftoneOrb} aria-hidden="true">
                <div className={styles.halftoneOrbInner} />
              </div>
              <p className={styles.exportModalHint}>Keep this tab open. Your download will start automatically when it finishes.</p>
              <div className={styles.exportModalActions}>
                <button type="button" className={styles.secondaryButton} onClick={handleCancelExport}>
                  Cancel
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </>
    );
  }

  return (
    <>
      <div style={isExportingVideo ? { filter: "blur(6px)", pointerEvents: "none", userSelect: "none" } : undefined}>
        <EditorShell topBar={topBar} leftPanel={leftPanel} stage={stage} rightPanel={rightPanel} bottomPanel={bottomPanel} />
      </div>
      {isExportingVideo ? (
        <div className={styles.exportModalOverlay} role="dialog" aria-modal="true" aria-label="Exporting video">
          <div className={styles.exportModal}>
            <p className={styles.exportModalEyebrow}>Export</p>
            <h2 className={styles.exportModalTitle}>Rendering your video</h2>
            <p className={styles.exportModalStatus} aria-live="polite">
              {exportProgress > 0 ? `Exporting... ${exportProgress}%` : "Preparing... 0%"}
            </p>
            <div className={styles.halftoneOrb} aria-hidden="true">
              <div className={styles.halftoneOrbInner} />
            </div>
            <p className={styles.exportModalHint}>Keep this tab open. Your download will start automatically when it finishes.</p>
            <div className={styles.exportModalActions}>
              <button type="button" className={styles.secondaryButton} onClick={handleCancelExport}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

export default function Home() {
  const mounted = useSyncExternalStore(subscribeNoop, getMountedClient, getMountedServer);
  if (!mounted) return <StudioLoadingShell />;
  // The user scope must be set before StudioApp reads any saved project.
  return (
    <ProjectStorageScope>
      <StudioApp />
    </ProjectStorageScope>
  );
}
