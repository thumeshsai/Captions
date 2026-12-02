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
  LockKeyhole,
  Play,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { Dropzone } from "@/components/Dropzone";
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
  CAPTION_STYLE_OPTIONS,
  CAPTION_STYLE_PRESETS,
  DEFAULT_CAPTION_SETTINGS,
  getCaptionStylePreset,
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
        captionStyle:
          typeof storedCaption?.captionStyle === "string" &&
          CAPTION_STYLE_PRESETS.some((o) => o.id === storedCaption.captionStyle)
            ? (storedCaption.captionStyle as CaptionSettings["captionStyle"])
            : DEFAULT_CAPTION_SETTINGS.captionStyle,
        animation:
          typeof storedAnimation === "string" &&
          CAPTION_ANIMATION_OPTIONS.some((o) => o.value === storedAnimation)
            ? (storedAnimation as CaptionAnimation)
            : DEFAULT_CAPTION_SETTINGS.animation,
      },
      cues: Array.isArray(parsed.cues)
        ? parsed.cues
            .filter((c): c is Cue => !!c && typeof c === "object")
            .map((c: any, i) => ({
              id: typeof c.id === "string" ? c.id : `cue-${i + 1}`,
              start: Number.isFinite(c.start) ? Math.max(0, c.start) : 0,
              end: Number.isFinite(c.end) ? Math.max(0, c.end) : 0,
              text: typeof c.text === "string" ? c.text : "",
              words: Array.isArray(c.words) ? c.words : undefined,
            }))
            .filter((c) => c.end > c.start || c.text.trim().length > 0)
        : [],
    };
  } catch {
    // Storage may be unavailable or contain bad data - safe to ignore.
    return null;
  }
}

const subscribeNoop = () => () => {};
const getHydratedClient = () => true;
const getHydratedServer = () => false;

function HydrationShell() {
  return (
    <main className={styles.app} aria-busy="true">
      <header className={styles.topbar}>
        <div className={styles.brand}>
          <span className={styles.brandMark} aria-hidden="true">
            <Clapperboard size={21} />
          </span>
          <span>
            <span className={styles.brandName}>
              Caption<span>Studios</span>
            </span>
            <span className={styles.brandTag}>Word-timed captions for Indian-language reels</span>
          </span>
        </div>
      </header>
      <section className={styles.hero}>
        <span className={styles.eyebrow}>
          <Sparkles size={12} aria-hidden="true" />
          Built for fast-turnaround reels
        </span>
        <h1>
          Reel-ready subtitles, <span className={styles.heroAccent}>timed to the word.</span>
        </h1>
        <p>Opening a fresh studio…</p>
      </section>
      <div className={styles.studio}>
        <section className={styles.panel}>
          <div className={styles.panelBody}>Loading your studio…</div>
        </section>
        <section className={styles.panel}>
          <div className={styles.timelineBody}>Preparing the timeline…</div>
        </section>
      </div>
    </main>
  );
}

export default function Home() {
  const initialSession = useMemo(() => readPersistedState(), []);
  const isHydrated = useSyncExternalStore(subscribeNoop, getHydratedClient, getHydratedServer);
  const [selection, setSelection] = useState<MediaSelection | null>(null);
  const [languageCode, setLanguageCode] = useState<LanguageCode>(initialSession?.languageCode ?? "unknown");
  const [mode, setMode] = useState<TranscribeMode>(initialSession?.mode ?? "transcribe");
  const [wordsPerLine, setWordsPerLine] = useState<WordsPerLine>(initialSession?.wordsPerLine ?? 3);
  const [keyterms, setKeyterms] = useState(initialSession?.keyterms ?? "");
  const [addBom, setAddBom] = useState(initialSession?.addBom ?? false);
  const [captionSettings, setCaptionSettings] = useState<CaptionSettings>(
    initialSession?.captionSettings ?? DEFAULT_CAPTION_SETTINGS,
  );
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

  const objectUrl = useRef<string | null>(null);
  const mediaRef = useRef<HTMLMediaElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const retryRef = useRef<((chunkIndex: number) => Promise<void>) | null>(null);
  const progressRef = useRef<TranscriptionProgress | null>(null);
  const lastItemsRef = useRef<TranscriptItem[]>([]);

  const cues = history.present;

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
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Private mode or quota - ignore.
    }
  }, [languageCode, mode, wordsPerLine, keyterms, addBom, captionSettings, cues]);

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
    void clearMediaSelection();
  }, [releaseObjectUrl]);

  const commitCues = useCallback((next: Cue[] | ((current: Cue[]) => Cue[])) => {
    setHistory((current) => {
      const value = typeof next === "function" ? next(current.present) : next;
      return { past: [...current.past.slice(-49), current.present], present: value, future: [] };
    });
  }, []);

  const handleGenerate = useCallback(async () => {
    if (!selection) return;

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
      const { chunks } = await prepareAudioChunks(selection.file);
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

  const busy = phase === "extracting" || phase === "transcribing" || phase === "building";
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
        ? `Finished with ${failed} failed part${failed === 1 ? "" : "s"}`
        : "Done — fine-tune your captions";
    }
    return "Ready when you are";
  }, [phase, chunkStatuses, progress]);

  useEffect(() => {
    if (phase === "extracting" || phase === "transcribing" || phase === "building") return;
    const items = lastItemsRef.current;
    if (!items.length) return;
    const built = buildCues(items, mode === "translate" ? "segment" : "word", { wordsPerLine });
    setHistory({ past: [], present: built, future: [] });
    setActiveCueId(null);
  }, [wordsPerLine, mode, phase]);

  if (!isHydrated) return <HydrationShell />;

  return (
    <main className={styles.app}>
      <header className={styles.topbar}>
        <div className={styles.brand}>
          <span className={styles.brandMark} aria-hidden="true">
            <Clapperboard size={20} />
          </span>
          <div>
            <span className={styles.brandName}>Caption<span>Studios</span></span>
            <span className={styles.brandTag}>Word-timed subtitles for Indian-language reels</span>
          </div>
        </div>
        <div className={styles.topMeta}>
          <LockKeyhole size={14} aria-hidden="true" />
          Local-first audio extraction
        </div>
      </header>

      <section className={styles.hero} aria-labelledby="page-title">
        <span className={styles.eyebrow}>
          <Sparkles size={12} aria-hidden="true" />
          Built for fast-turnaround reels
        </span>
        <h1 id="page-title">
          Reel-ready subtitles, <span className={styles.heroAccent}>timed to the word.</span>
        </h1>
        <p>
          Drop a clip, choose how the words should look, then export editable SRT or VTT for
          CapCut, Premiere or DaVinci. Made for <strong>Telugu, Hindi, Tamil, Kannada, Malayalam</strong>{" "}
          and English.
        </p>
      </section>

      <div className={styles.studio}>
        <section className={styles.panel} aria-labelledby="source-heading">
          <header className={styles.panelHeader}>
            <span className={styles.stepChip} aria-hidden="true">01</span>
            <div className={styles.panelHeading}>
              <h2 id="source-heading">Source clip</h2>
              <p>Video or audio, up to 3 minutes</p>
            </div>
            <span className={`${styles.panelMeta} ${selection ? styles.panelMetaLive : ""}`}>
              {selection ? "Ready" : "No media"}
            </span>
          </header>

          <div className={styles.panelBody}>
            <Dropzone hasSelection={Boolean(selection)} onSelect={handleSelect} />

            {selection && (
              <VideoPreview
                selection={selection}
                onRemove={handleRemove}
                cues={cues}
                captionSettings={captionSettings}
                mediaRef={mediaRef}
              />
            )}

            <fieldset className={styles.settings} disabled={busy}>
              <legend className={styles.sectionTitle}>
                <SlidersHorizontal size={13} aria-hidden="true" /> Subtitle setup
              </legend>
              <div className={styles.settingsGrid}>
                <label className={styles.field}>
                  <span>Language</span>
                  <select value={languageCode} onChange={(event) => setLanguageCode(event.target.value as LanguageCode)}>
                    {LANGUAGES.map((language) => (
                      <option key={language.value} value={language.value}>{language.label}</option>
                    ))}
                  </select>
                </label>
                <label className={styles.field}>
                  <span>Output style</span>
                  <select value={mode} onChange={(event) => setMode(event.target.value as TranscribeMode)}>
                    {OUTPUT_STYLES.map((style) => (
                      <option key={style.value} value={style.value}>{style.label}</option>
                    ))}
                  </select>
                </label>
                <label className={styles.field}>
                  <span>Words per chunk</span>
                  <select value={wordsPerLine} onChange={(event) => setWordsPerLine(Number(event.target.value) as WordsPerLine)}>
                    <option value={1}>1 — tight</option>
                    <option value={2}>2 — punchy</option>
                    <option value={3}>3 — balanced</option>
                  </select>
                </label>
                <label className={`${styles.field} ${styles.fullField}`}>
                  <span>Names / terms in this video <em>optional</em></span>
                  <input
                    type="text"
                    value={keyterms}
                    placeholder="e.g. Sarvam, New Delhi, Vistaar"
                    onChange={(event) => setKeyterms(event.target.value)}
                  />
                </label>
              </div>
              <p className={styles.styleNote}>{activeStyleNote}</p>
            </fieldset>

            <fieldset className={styles.settings} disabled={!selection || busy}>
              <legend className={styles.sectionTitle}>
                <Captions size={13} aria-hidden="true" /> Preview style
              </legend>
              <div className={styles.settingsGrid}>
                <label className={styles.field}>
                  <span>Size — {captionSettings.fontSize}px</span>
                  <input
                    type="range"
                    min={CAPTION_FONT_MIN}
                    max={CAPTION_FONT_MAX}
                    value={captionSettings.fontSize}
                    onChange={(event) => setCaptionSettings((current) => ({ ...current, fontSize: Number(event.target.value) }))}
                  />
                </label>
                <label className={styles.field}>
                  <span>Position</span>
                  <select
                    value={captionSettings.position}
                    onChange={(event) => setCaptionSettings((current) => ({ ...current, position: event.target.value as CaptionPosition }))}
                  >
                    {CAPTION_POSITION_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </label>
                <label className={styles.field}>
                  <span>Caption font</span>
                  <select
                    value={captionSettings.font}
                    onChange={(event) => setCaptionSettings((current) => ({ ...current, font: event.target.value as CaptionFont }))}
                  >
                    {CAPTION_FONT_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </label>
                <label className={styles.field}>
                  <span>Caption style</span>
                  <select
                    value={captionSettings.captionStyle}
                    onChange={(event) => {
                      const captionStyle = event.target.value as CaptionSettings["captionStyle"];
                      const preset = getCaptionStylePreset(captionStyle);
                      setCaptionSettings((current) => ({
                        ...current,
                        captionStyle,
                        wordHighlight: true,
                        highlightColor: preset.highlightColor,
                        ...(preset.position ? { position: preset.position } : {}),
                        ...(preset.font ? { font: preset.font } : {}),
                        ...(preset.fontSize ? { fontSize: Math.max(current.fontSize, preset.fontSize) } : {}),
                        ...(preset.animation ? { animation: preset.animation } : {}),
                      }));
                      if (preset.mode === "hormozi" || preset.mode === "mrbeast") setWordsPerLine(2);
                    }}
                  >
                    {Array.from(new Set(CAPTION_STYLE_OPTIONS.map((o) => o.group))).map((group) => (
                      <optgroup key={group} label={group}>
                        {CAPTION_STYLE_OPTIONS.filter((o) => o.group === group).map((option) => (
                          <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
                <label className={styles.field}>
                  <span>Animation</span>
                  <select
                    value={captionSettings.animation}
                    onChange={(event) =>
                      setCaptionSettings((current) => ({ ...current, animation: event.target.value as CaptionAnimation }))
                    }
                  >
                    {CAPTION_ANIMATION_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </label>
                <label className={styles.field}>
                  <span>Karaoke highlight</span>
                  <input
                    type="checkbox"
                    checked={captionSettings.wordHighlight}
                    onChange={(event) => setCaptionSettings((current) => ({ ...current, wordHighlight: event.target.checked }))}
                  />
                </label>
              </div>
              <p className={styles.styleNote}>
                Latin typefaces fall back to Noto Sans for Telugu and other Indic scripts.
              </p>
            </fieldset>

            <div className={styles.generateRow}>
              <button
                type="button"
                className={styles.generateButton}
                onClick={() => void handleGenerate()}
                disabled={!selection || busy}
              >
                {busy ? <Loader2 size={15} className={styles.spin} /> : <Sparkles size={15} />}
                {busy ? progressLabel : "Generate Subtitles"}
              </button>
              {busy && (
                <button type="button" className={styles.cancelButton} onClick={() => abortRef.current?.abort()}>
                  Cancel
                </button>
              )}
            </div>

            {(error || chunkStatuses.length > 0) && (
              <div className={styles.progressBox} aria-live="polite">
                <p className={styles.progressLabel}>{progressLabel}</p>
                {error && (
                  <p className={styles.errorBox} role="alert"><AlertCircle size={14} /> {error}</p>
                )}
                {chunkStatuses.map((chunk) => (
                  <div key={chunk.chunkIndex} className={styles.chunkRow}>
                    <span className={styles.chunkNumber}>#{chunk.chunkIndex + 1}</span>
                    <span className={styles.chunkTime}>
                      {chunk.startSec.toFixed(1)}s · {chunk.durationSec.toFixed(1)}s
                    </span>
                    <span className={`${styles.chunkStatus} ${styles[`status_${chunk.status}`]}`}>
                      {chunk.status === "running" ? <Loader2 size={12} className={styles.spin} /> : null}
                      {chunk.status === "done" ? <Check size={12} /> : null}
                      {chunk.status === "error" ? <AlertCircle size={12} /> : null}
                      {chunk.status}
                    </span>
                    {chunk.status === "error" && (
                      <button type="button" className={styles.retryButton} onClick={() => void handleRetryChunk(chunk.chunkIndex)}>
                        <RotateCcw size={12} /> Retry this part
                      </button>
                    )}
                    {chunk.error && chunk.status === "error" && (
                      <span className={styles.chunkError}>{chunk.error}</span>
                    )}
                  </div>
                ))}
              </div>
            )}

            {selection && (
              <button
                type="button"
                className={styles.seekButton}
                onClick={() => {
                  if (!mediaRef.current) return;
                  mediaRef.current.currentTime = 0;
                  mediaRef.current.play().catch(() => undefined);
                }}
              >
                <Play size={13} /> Preview from start
              </button>
            )}

            <div className={styles.privacy}>
              <ShieldCheck size={16} aria-hidden="true" />
              <p>
                <strong>Private by design.</strong> Your video never leaves this browser. Only short
                16 kHz audio chunks are sent to Sarvam AI for transcription.
              </p>
            </div>
          </div>
        </section>

        <section className={styles.panel} aria-labelledby="timeline-heading">
          <header className={styles.panelHeader}>
            <span className={styles.stepChip} aria-hidden="true">02</span>
            <div className={styles.panelHeading}>
              <h2 id="timeline-heading">Timeline</h2>
              <p>Edit, retime and export</p>
            </div>
            <span className={styles.panelMeta}>{cues.length ? `${cues.length} cues` : "No cues yet"}</span>
          </header>

          <div className={styles.timelineBody}>
            {cues.length === 0 ? (
              <div className={styles.empty}>
                <div className={styles.skeleton} aria-hidden="true">
                  {[0, 1, 2].map((row) => (
                    <div className={styles.skeletonRow} key={row}>
                      <span className={styles.skeletonTime} />
                      <span className={styles.skeletonLine} />
                      <span className={`${styles.skeletonLine} ${styles.skeletonLineShort}`} />
                    </div>
                  ))}
                </div>
                <div className={styles.emptyCopy}>
                  <span className={styles.emptyIcon} aria-hidden="true"><Captions size={20} /></span>
                  <div>
                    <h3>Your captions will land here</h3>
                    <p>
                      Generate a first pass, then split, merge and nudge every line. The caption
                      overlay updates as you type — no round trip to a server.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <Timeline
                cues={cues}
                activeCueId={activeCueId}
                canUndo={history.past.length > 0}
                canRedo={history.future.length > 0}
                onSelect={handleSelectCue}
                onEdit={handleEdit}
                onSplit={handleSplit}
                onMerge={handleMerge}
                onDelete={handleDelete}
                onNudge={handleNudge}
                onMove={handleMove}
                onUndo={handleUndo}
                onRedo={handleRedo}
              />
            )}

            <div className={styles.exportBar} id="export-bar">
              <label className={styles.bomLabel}>
                <input type="checkbox" checked={addBom} onChange={(event) => setAddBom(event.target.checked)} />
                Add BOM (some Windows editors)
              </label>
              <button type="button" className={styles.exportButtonActive} disabled={!cues.length} onClick={() => handleExport("srt")}>
                <FileDown size={13} /> SRT
              </button>
              <button type="button" className={styles.exportButtonActive} disabled={!cues.length} onClick={() => handleExport("vtt")}>
                <FileDown size={13} /> VTT
              </button>
              <button type="button" className={styles.exportButtonActive} disabled={!cues.length} onClick={() => handleExport("ass")}>
                <FileDown size={13} /> ASS
              </button>
              <button
                type="button"
                className={styles.exportButtonActive}
                disabled={!cues.length || selection?.kind !== "video" || isExportingVideo}
                onClick={() => void handleDownloadVideo()}
              >
                {isExportingVideo ? <Loader2 size={13} className={styles.spin} /> : <FileDown size={13} />}
                {isExportingVideo ? `Exporting ${exportProgress}%` : "Download"}
              </button>
              <button type="button" className={styles.exportButtonActive} disabled={!cues.length} onClick={() => void handleCopy()}>
                {copied ? <Check size={13} /> : <ClipboardCopy size={13} />}
                {copied ? "Copied" : "Copy transcript"}
              </button>
            </div>
          </div>
        </section>
      </div>

      <footer className={styles.footer}>
        <span>Drop it. Transcribe it. Ship it.</span>
        <span className={styles.footerLanguages}>
          <span>Telugu</span><span className={styles.footerDot} />
          <span>Hindi</span><span className={styles.footerDot} />
          <span>Tamil</span><span className={styles.footerDot} />
          <span>Kannada</span><span className={styles.footerDot} />
          <span>Malayalam</span><span className={styles.footerDot} />
          <span>English</span>
        </span>
      </footer>
    </main>
  );
}
