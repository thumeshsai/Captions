"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  AlertCircle,
  Captions,
  Check,
  Clapperboard,
  ClipboardCopy,
  FileDown,
  Loader2,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { Dropzone } from "@/components/Dropzone";
import { EditorShell } from "@/components/EditorShell";
import { TemplateCard } from "@/components/TemplateCard";
import { Timeline } from "@/components/Timeline";
import { VideoPreview } from "@/components/VideoPreview";
import { prepareAudioChunks } from "@/lib/audio";
import type { MediaSelection } from "@/lib/media/types";
import { getMediaKind } from "@/lib/media/validate";
import type { LanguageCode, TranscribeMode } from "@/lib/sarvam/types";
import { buildCues } from "@/lib/subtitles/cues";
import { applyCuePatch } from "@/lib/subtitles/karaoke";
import { copyTranscript, downloadCueFile, downloadVideoWithCaptions } from "@/lib/subtitles/export";
import type { Cue, WordsPerLine } from "@/lib/subtitles/types";
import { mergeCueWithNext, moveCue, nudgeCue, splitCue } from "@/lib/timeline/edit";
import {
  CAPTION_ANIMATION_OPTIONS,
  CAPTION_FONT_MIN,
  CAPTION_FONT_OPTIONS,
  CAPTION_FONT_MAX,
  CAPTION_FONT_STACK,
  CAPTION_POSITION_OPTIONS,
  CAPTION_STYLE_PRESETS,
  DEFAULT_CAPTION_SETTINGS,
  getCaptionStylePreset,
  normalizeCaptionStyleId,
  type CaptionAnimation,
  type CaptionFont,
  type CaptionPosition,
  type CaptionSettings,
} from "@/lib/timeline/types";
import { orchestrateTranscription, type TranscriptionProgress } from "@/lib/transcribe";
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

const STORAGE_KEY = "captionstudios.session.v1";
const LEGACY_KARAOKE_HIGHLIGHT = "#facc15";

const MEDIA_DB = "captionstudios-media";
const MEDIA_STORE = "selection";
const MEDIA_KEY = "current";

type StoredMedia = { name: string; type: string; blob: Blob; durationSec: number; kind: "video" | "audio" };

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(MEDIA_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(MEDIA_STORE)) db.createObjectStore(MEDIA_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveMediaSelection(data: StoredMedia): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, "readwrite");
      tx.objectStore(MEDIA_STORE).put(data, MEDIA_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch { /* ignore */ }
}

async function loadMediaSelection(): Promise<StoredMedia | null> {
  try {
    const db = await openMediaDb();
    const result = await new Promise<StoredMedia | null>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, "readonly");
      const req = tx.objectStore(MEDIA_STORE).get(MEDIA_KEY);
      req.onsuccess = () => resolve((req.result as StoredMedia) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch { return null; }
}

async function clearMediaSelection(): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, "readwrite");
      tx.objectStore(MEDIA_STORE).delete(MEDIA_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch { /* ignore */ }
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
    const raw = window.localStorage.getItem(STORAGE_KEY);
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
            ? Math.min(CAPTION_FONT_MAX, Math.max(CAPTION_FONT_MIN, storedFontSize))
            : DEFAULT_CAPTION_SETTINGS.fontSize,
        position: CAPTION_POSITION_OPTIONS.some((item) => item.value === storedPosition)
          ? (storedPosition as CaptionPosition)
          : DEFAULT_CAPTION_SETTINGS.position,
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

function StudioLoadingShell() {
  return (
    <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', background: '#0c0b0a', color: '#f5f1eb', fontFamily: 'sans-serif' }}>
      <div style={{ opacity: 0.7, fontSize: 14 }}>Loading studio...</div>
    </main>
  );
}

function StudioApp() {
    const initialSession = useMemo(() => {
    try { return readPersistedState(); } catch { return null; }
  }, []);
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
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isExportingVideo, setIsExportingVideo] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [activeCueId, setActiveCueId] = useState<string | null>(null);
  const [waveformPeaks, setWaveformPeaks] = useState<number[]>([]);
  const [playheadSec, setPlayheadSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const objectUrl = useRef<string | null>(null);
  const mediaRef = useRef<HTMLMediaElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const retryRef = useRef<((chunkIndex: number) => Promise<void>) | null>(null);
  const progressRef = useRef<TranscriptionProgress | null>(null);
  const lastItemsRef = useRef<TranscriptItem[]>(initialSession?.transcriptItems ?? []);
  const prevWordsPerLine = useRef<WordsPerLine>(initialSession?.wordsPerLine ?? 3);

  const cues = history.present;
  const [restoreReady] = useState(true);

  // Persist settings and timeline so refresh keeps the current state.
  useEffect(() => {
    try {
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
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Private mode or quota - ignore.
    }
  }, [languageCode, mode, wordsPerLine, keyterms, addBom, captionSettings, cues, transcriptMeta]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const stored = await loadMediaSelection();
      if (cancelled || !stored) return;
      setSelection((current) => {
        if (current) return current;
        const file = new File([stored.blob], stored.name, { type: stored.type });
        const url = URL.createObjectURL(file);
        objectUrl.current = url;
        return { file, url, durationSec: stored.durationSec, kind: stored.kind };
      });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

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
    const sync = () => setPlayheadSec(el.currentTime);
    el.addEventListener("timeupdate", sync);
    el.addEventListener("seeked", sync);
    el.addEventListener("loadedmetadata", sync);
    let raf = 0;
    const tick = () => {
      setPlayheadSec(el.currentTime);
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

  const handleSelect = useCallback(
    (file: File, durationSec: number) => {
      const kind = getMediaKind(file);
      if (!kind) return;

      abortRef.current?.abort();
      abortRef.current = null;
      retryRef.current = null;
      progressRef.current = null;
      setProgress(null);
      setPhase("idle");
      setError(null);
      setActiveCueId(null);
      setHistory({ past: [], present: [], future: [] });
      lastItemsRef.current = [];
      setTranscriptMeta(null);

      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
      const url = URL.createObjectURL(file);
      objectUrl.current = url;
      setSelection({ file, url, durationSec, kind });
      void saveMediaSelection({ name: file.name, type: file.type, blob: file, durationSec, kind });
    },
    [],
  );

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
    setActiveCueId(null);
    setHistory({ past: [], present: [], future: [] });
    lastItemsRef.current = [];
    setTranscriptMeta(null);
    void clearMediaSelection();
  }, [releaseObjectUrl]);

  const busy = phase === "extracting" || phase === "transcribing" || phase === "building";

  const commitCues = useCallback((next: Cue[] | ((current: Cue[]) => Cue[])) => {
    setHistory((current) => {
      const value = typeof next === "function" ? next(current.present) : next;
      return { past: [...current.past.slice(-49), current.present], present: value, future: [] };
    });
  }, []);

  const handleGenerate = useCallback(async (force = false) => {
    if (!selection || busy) return;

    // Reuse existing transcription (no API call) when we already have it for this file/mode/language.
    const canReuse =
      !force &&
      lastItemsRef.current.length > 0 &&
      transcriptMeta?.fileName === selection.file.name &&
      transcriptMeta?.mode === mode &&
      transcriptMeta?.languageCode === languageCode;
    if (canReuse) {
      const built = buildCues(lastItemsRef.current, mode === "translate" ? "segment" : "word", { wordsPerLine });
      commitCues(built);
      setPhase("done");
      setError(null);
      return;
    }

    setError(null);
    setCopied(false);
    setActiveCueId(null);
    setHistory({ past: [], present: [], future: [] });
    lastItemsRef.current = [];
    const controller = new AbortController();
    abortRef.current = controller;
    setPhase("extracting");
    progressRef.current = null;
    setProgress(null);

    try {
      const { chunks, peaks } = await prepareAudioChunks(selection.file);
      setWaveformPeaks(peaks);
      if (controller.signal.aborted) return;

      setPhase("transcribing");
      const result = await orchestrateTranscription({
        file: selection.file,
        chunks,
        languageCode,
        mode,
        keyterms: keyterms.split(",").map((term) => term.trim()).filter(Boolean).slice(0, 50),
        signal: controller.signal,
        onProgress: (value) => {
          progressRef.current = value;
          setProgress(value);
          lastItemsRef.current = value.items;
          const built = buildCues(value.items, mode === "translate" ? "segment" : "word", { wordsPerLine });
          setHistory((current) => ({ ...current, present: built }));
        },
      });

      if (controller.signal.aborted) return;

      setPhase("building");
      lastItemsRef.current = result.items;
      setTranscriptMeta({ fileName: selection.file.name, mode, languageCode });
      const built = buildCues(result.items, mode === "translate" ? "segment" : "word", { wordsPerLine });
      commitCues(built);
      retryRef.current = result.retryChunk;

      const failed = result.chunks.filter((chunk) => chunk.status === "error").length;
      if (failed > 0) {
        setError(
          `${failed} part${failed === 1 ? "" : "s"} could not be transcribed. Retry ${failed === 1 ? "it" : "them"} below.`,
        );
      }
      setPhase("done");
    } catch (cause) {
      if ((cause as Error).name === "AbortError" || controller.signal.aborted) return;
      setError(cause instanceof Error ? cause.message : "Could not generate subtitles. Try again.");
      setPhase("idle");
    }
  }, [selection, languageCode, mode, keyterms, wordsPerLine, commitCues]);

  const handleRetryChunk = useCallback(async (chunkIndex: number) => {
    if (!retryRef.current) return;
    setError(null);
    await retryRef.current(chunkIndex);
    const latest = progressRef.current;
    if (latest) {
      const built = buildCues(latest.items, mode === "translate" ? "segment" : "word", { wordsPerLine });
      commitCues(built);
      if (latest.failedChunks > 0) {
        setError(
          `${latest.failedChunks} part${latest.failedChunks === 1 ? "" : "s"} still need${latest.failedChunks === 1 ? "s" : ""} attention. Retry ${latest.failedChunks === 1 ? "it" : "them"} below.`,
        );
      }
    }
  }, [mode, wordsPerLine, commitCues]);

  const handleEdit = useCallback(
    (id: string, patch: Partial<Cue>) => {
      commitCues((current) =>
        current.map((cue) => (cue.id === id ? applyCuePatch(cue, patch) : cue)),
      );
    },
    [commitCues],
  );

  const handleSelectCue = useCallback((id: string) => {
    const cue = cues.find((item) => item.id === id);
    if (!cue || !mediaRef.current) return;
    mediaRef.current.currentTime = cue.start;
    mediaRef.current.play().catch(() => undefined);
    setActiveCueId(id);
  }, [cues]);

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
    setActiveCueId(id);
  }, [cues, commitCues, playheadSec]);

  const handleSplitAtPlayhead = useCallback(() => {
    const t = mediaRef.current?.currentTime ?? playheadSec;
    const target = cues.find((c) => c.id === activeCueId && t > c.start + 0.05 && t < c.end - 0.05)
      ?? cues.find((c) => t > c.start + 0.05 && t < c.end - 0.05);
    if (target) handleSplit(target.id);
  }, [cues, activeCueId, handleSplit, playheadSec]);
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

  const handleExport = useCallback(
    (format: "srt" | "vtt" | "ass") => downloadCueFile(cues, format, addBom, selection?.file.name),
    [cues, addBom, selection],
  );

  const handleCopy = useCallback(async () => {
    await copyTranscript(cues);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }, [cues]);

  const handleDownloadVideo = useCallback(async () => {
    if (!selection || selection.kind !== "video") return;
    const media = mediaRef.current;
    if (!(media instanceof HTMLVideoElement)) return;
    setIsExportingVideo(true);
    setExportProgress(0);
    setError(null);
    try {
      await downloadVideoWithCaptions(media, cues, selection.file.name, {
        fontSize: captionSettings.fontSize,
        position: captionSettings.position,
        captionStyle: captionSettings.captionStyle,
        highlightColor: captionSettings.highlightColor,
        fontFamily: CAPTION_FONT_STACK[captionSettings.font],
        onProgress: (p) => setExportProgress(Math.round(p)),
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not export video with captions.");
    } finally {
      setIsExportingVideo(false);
      setExportProgress(0);
    }
  }, [selection, cues, captionSettings.fontSize, captionSettings.position]);


  const activeStyleNote = OUTPUT_STYLES.find((style) => style.value === mode)?.note ?? "";
  const chunkStatuses = useMemo(() => progress?.chunks ?? [], [progress]);

  const progressLabel = useMemo(() => {
    if (phase === "extracting") return "Extracting audio…";
    if (phase === "transcribing") {
      const count = chunkStatuses.filter((c) => c.status === "done").length;
      return `Transcribing part ${Math.min(count + 1, chunkStatuses.length || 1)} of ${chunkStatuses.length || 1}…`;
    }
    if (phase === "building") return "Building subtitles…";
    if (phase === "done") {
      const failed = progress?.failedChunks ?? 0;
      return failed > 0
        ? `Finished with ${failed} failed chunk${failed === 1 ? "" : "s"}`
        : "Done — fine-tune your captions";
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
    setActiveCueId(null);
  }, [wordsPerLine, phase, transcriptMeta?.mode]);

﻿
  const saveStatus = "Saved" as const;

  const outputScriptLabel =
    mode === "transcribe" ? "Native" : mode === "codemix" ? "Mixed" : mode === "translit" ? "Roman" : "English";
  const canExportVideo = Boolean(selection?.kind === "video" && cues.length > 0 && !isExportingVideo);

  const topBar = (
    <>
      <div className={styles.brand}>
        <span className={styles.brandMark} aria-hidden="true">
          <Clapperboard size={18} />
        </span>
        <div className={styles.brandText}>
          <span className={styles.brandName}>Caption<span>Studios</span></span>
          <span className={styles.saveStatus} aria-live="polite">
            {saveStatus}
          </span>
        </div>
      </div>
      <div className={styles.topActions}>
        <button type="button" className={styles.secondaryButton} onClick={handleRemove}>
          <RotateCcw size={14} aria-hidden="true" /> New clip
        </button>
        <button type="button" className={styles.secondaryButton} disabled={!cues.length} onClick={() => handleExport("srt")}>
          <FileDown size={14} aria-hidden="true" /> Download .SRT
        </button>
        <button type="button" className={styles.secondaryButton} disabled={!cues.length} onClick={() => handleExport("vtt")}>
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
      <div className={styles.panelSection}>
        <div className={styles.sectionHead}>
          <div>
            <p className={styles.sectionTitle}><Captions size={13} aria-hidden="true" /> Captions</p>
            <p className={styles.sectionSub}>Edit text and timing</p>
          </div>
          <span className={styles.scriptBadge} title="Current output script">{outputScriptLabel}</span>
        </div>

        <div className={styles.captionList} aria-label="Caption list">
          {cues.length === 0 ? (
            <div className={styles.emptyList}>
              <p className={styles.emptyListTitle}>No captions yet</p>
              <p className={styles.emptyListText}>Upload a clip and generate subtitles, or they’ll appear here after transcription.</p>
            </div>
          ) : (
            cues.map((cue, index) => (
              <div key={cue.id} className={`${styles.captionRow} ${activeCueId === cue.id ? styles.captionRowActive : ""}`}>
                <button type="button" className={styles.captionTime} onClick={() => handleSelectCue(cue.id)} aria-label={`Play cue ${index + 1}`}>
                  {cue.start.toFixed(2)}s
                </button>
                <textarea
                  className={styles.captionTextInput}
                  rows={2}
                  value={cue.text}
                  aria-label={`Caption ${index + 1} text`}
                  onChange={(event) => handleEdit(cue.id, { text: event.target.value })}
                />
              </div>
            ))
          )}
        </div>
      </div>

      <div className={styles.panelSection}>
        <p className={styles.sectionTitle}><SlidersHorizontal size={13} aria-hidden="true" /> Language &amp; terms</p>
        <label className={styles.field}>
          <span>Language</span>
          <select value={languageCode} onChange={(event) => setLanguageCode(event.target.value as LanguageCode)} disabled={busy}>
            {LANGUAGES.map((language) => (
              <option key={language.value} value={language.value}>{language.label}</option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          <span>Output style</span>
          <select value={mode} onChange={(event) => setMode(event.target.value as TranscribeMode)} disabled={busy}>
            {OUTPUT_STYLES.map((style) => (
              <option key={style.value} value={style.value}>{style.label}</option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          <span>Names / terms <em>optional</em></span>
          <input
            type="text"
            value={keyterms}
            placeholder="e.g. Sarvam, New Delhi"
            disabled={busy}
            onChange={(event) => setKeyterms(event.target.value)}
          />
        </label>
        <p className={styles.styleNote}>{activeStyleNote}</p>
        <div className={styles.generateRow}>
          <button type="button" className={styles.generateButton} onClick={() => void handleGenerate(false)} disabled={!selection || busy}>
            {busy ? <Loader2 size={15} className={styles.spin} aria-hidden="true" /> : <Sparkles size={15} aria-hidden="true" />}
            {busy ? progressLabel : "Generate Subtitles"}
          </button>
          {busy && (
            <button type="button" className={styles.secondaryButton} onClick={() => abortRef.current?.abort()}>Cancel</button>
          )}
        </div>
        {(error || chunkStatuses.length > 0) && (
          <div className={styles.progressBox} aria-live="polite">
            <p className={styles.progressLabel}>{progressLabel}</p>
            {busy && (
              <div className={styles.progressTrack} aria-hidden="true">
                <div
                  className={styles.progressFill}
                  style={{ width: `${progress ? Math.max(4, (progress.completedChunks / Math.max(1, progress.totalChunks)) * 100) : 18}%` }}
                />
              </div>
            )}
            {error && <p className={styles.errorBox} role="alert"><AlertCircle size={14} aria-hidden="true" /> {error}</p>}
            {chunkStatuses.map((chunk) => (
              <div key={chunk.chunkIndex} className={styles.chunkRow}>
                <span className={styles.chunkNumber}>#{chunk.chunkIndex + 1}</span>
                <span className={`${styles.chunkStatus} ${styles[`status_${chunk.status}`]}`}>{chunk.status}</span>
                {chunk.status === "error" && (
                  <button type="button" className={styles.retryButton} onClick={() => void handleRetryChunk(chunk.chunkIndex)}>
                    <RotateCcw size={12} aria-hidden="true" /> Retry
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        <div className={styles.privacy}>
          <ShieldCheck size={15} aria-hidden="true" />
          <p><strong>Private by design.</strong> Video stays local; only short 16 kHz audio chunks are sent for transcription.</p>
        </div>
      </div>
    </>
  );

  const stage = !selection ? (
    <div className={styles.emptyStage}>
      <div className={styles.emptyStageInner}>
        <p className={styles.emptyStageEyebrow}><Sparkles size={12} aria-hidden="true" /> CaptionStudios</p>
        <h2 className={styles.emptyStageTitle}>Drop a reel to start</h2>
        <p className={styles.emptyStageText}>Upload a short video or audio clip. Your media stays on this device.</p>
        <Dropzone hasSelection={false} onSelect={handleSelect} />
      </div>
    </div>
  ) : (
    <div className={styles.stageInner}>
      <div className={styles.phoneWrap}>
        <div className={styles.phone}>
          <VideoPreview
            selection={selection}
            onRemove={handleRemove}
            cues={cues}
            captionSettings={captionSettings}
            mediaRef={mediaRef}
            onPlayStateChange={setIsPlaying}
            onTimeUpdate={setPlayheadSec}
          />
        </div>
      </div>
    </div>
  );

﻿
  const rightPanel = (
    <>
      <div className={styles.panelSection}>
        <div className={styles.sectionHead}>
          <div>
            <p className={styles.sectionTitle}><Captions size={13} aria-hidden="true" /> Caption templates</p>
            <p className={styles.sectionSub}>Pick a look, then fine-tune it.</p>
          </div>
        </div>
        {(["Clean", "Pop"] as const).map((group) => (
          <div key={group} className={styles.templateGroup}>
            <p className={styles.templateGroupLabel}>{group}</p>
            <div className={styles.templateGrid}>
              {CAPTION_STYLE_PRESETS.filter((preset) => preset.group === group).map((preset) => (
                <TemplateCard
                  key={preset.id}
                  preset={preset}
                  selected={captionSettings.captionStyle === preset.id}
                  onSelect={(captionStyle) => {
                    const nextPreset = getCaptionStylePreset(captionStyle);
                    setCaptionSettings((current) => ({
                      ...current,
                      captionStyle: nextPreset.id,
                      wordHighlight: true,
                      highlightColor: nextPreset.highlightColor,
                      ...(nextPreset.position ? { position: nextPreset.position } : {}),
                      ...(nextPreset.font ? { font: nextPreset.font } : {}),
                      ...(nextPreset.fontSize ? { fontSize: Math.max(current.fontSize, nextPreset.fontSize) } : {}),
                      ...(nextPreset.animation ? { animation: nextPreset.animation } : {}),
                    }));
                    if (nextPreset.mode === "hormozi" || nextPreset.mode === "mrbeast") setWordsPerLine(2);
                  }}
                />
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className={styles.panelSection}>
        <p className={styles.sectionTitle}><SlidersHorizontal size={13} aria-hidden="true" /> Fine tune</p>
        <label className={styles.field}>
          <span>Size — {captionSettings.fontSize}px</span>
          <input type="range" min={CAPTION_FONT_MIN} max={CAPTION_FONT_MAX} value={captionSettings.fontSize}
            onChange={(event) => setCaptionSettings((current) => ({ ...current, fontSize: Number(event.target.value) }))} />
        </label>
        <label className={styles.field}>
          <span>Position</span>
          <select value={captionSettings.position} onChange={(event) => setCaptionSettings((current) => ({ ...current, position: event.target.value as CaptionPosition }))}>
            {CAPTION_POSITION_OPTIONS.map((option) => (<option key={option.value} value={option.value}>{option.label}</option>))}
          </select>
        </label>
        <label className={styles.field}>
          <span>Caption font</span>
          <select value={captionSettings.font} onChange={(event) => setCaptionSettings((current) => ({ ...current, font: event.target.value as CaptionFont }))}>
            {CAPTION_FONT_OPTIONS.map((option) => (<option key={option.value} value={option.value}>{option.label}</option>))}
          </select>
        </label>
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
        <p className={styles.styleNote}>Styles apply instantly to preview and export.</p>
      </div>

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
            onSelect={handleSelectCue}
            onEdit={handleEdit}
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
            isPlaying={isPlaying}
            onPlayPause={handlePlayPause}
          />
        )}
      </div>
    </div>
  );

  return <EditorShell topBar={topBar} leftPanel={leftPanel} stage={stage} rightPanel={rightPanel} bottomPanel={bottomPanel} />;
}

export default function Home() {
  const mounted = useSyncExternalStore(subscribeNoop, getMountedClient, getMountedServer);
  if (!mounted) return <StudioLoadingShell />;
  return <StudioApp />;
}
