"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import { writeActiveProject, writePendingHandoff } from "@/lib/projects/storage";
import type { ProjectHandoff } from "@/lib/projects/types";
import { AuthPromptModal } from "@/components/AuthPromptModal";
import styles from "./Dashboard.module.css";

type Lang = "te" | "tg" | "en" | "mixed";
type CaptionLine = { start: number; end: number; text: string };

type SampleConfig = {
  id: string;
  video: string;
  files: Partial<Record<Lang, string>>;
};

const SAMPLE_CONFIGS: SampleConfig[] = [
  {
    id: "demo",
    video: "/samples/Main.mp4",
    files: {
      te: "/samples/captions/Demo-Native.json",
      en: "/samples/captions/english.json",
      tg: "/samples/captions/Demo-Roman.json",
    },
  },
];

const DEMO_POSTER = "/samples/optimized/Demo-poster.jpg";

const LANGS: { id: Lang; label: string; name: string }[] = [
  { id: "te", label: "Native Telugu", name: "Native Telugu" },
  { id: "en", label: "English", name: "English" },
  { id: "tg", label: "Tenglish (Roman)", name: "Tenglish (Roman)" },
  { id: "mixed", label: "Mixed", name: "Mixed Telugu + English" },
];

const ROW_STEP = 78; // 72px row + 6px gap

function normalizeToLines(data: unknown): CaptionLine[] | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  const languages = d.languages;
  if (languages && typeof languages === "object") return null;
  const cuesRaw = Array.isArray(d.cues) ? d.cues : null;
  if (cuesRaw) {
    const lines: CaptionLine[] = cuesRaw.map((c) => {
      if (!c || typeof c !== "object") return null;
      const r = c as Record<string, unknown>;
      const start = Number(r.start ?? 0);
      const end = Number(r.end ?? start);
      const text = typeof r.text === "string" ? r.text : "";
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || !text.trim()) return null;
      return { start, end, text };
    }).filter((x): x is CaptionLine => !!x);
    if (lines.length > 0) return lines;
  }
  return null;
}

function extractLangFromNewSchema(data: unknown, lang: Lang): CaptionLine[] | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  const languages = d.languages;
  if (!languages || typeof languages !== "object") return null;
  const arr = (languages as Record<string, unknown>)[lang];
  if (!Array.isArray(arr)) return null;
  const lines = arr.map((x) => {
    if (!x || typeof x !== "object") return null;
    const r = x as Record<string, unknown>;
    const start = Number(r.start);
    const end = Number(r.end);
    const text = typeof r.text === "string" ? r.text : "";
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
    return { start, end, text };
  }).filter((x): x is CaptionLine => !!x);
  return lines.length > 0 ? lines : null;
}

type SampleEditorSectionProps = {
  selectedSampleId?: string;
  showHeading?: boolean;
  showTryInEditor?: boolean;
  languageSelectorVariant?: "default" | "pill";
};

export function SampleEditorSection({
  selectedSampleId,
  showHeading = true,
  showTryInEditor = true,
  languageSelectorVariant = "default",
}: SampleEditorSectionProps) {
  const router = useRouter();
  const { isSignedIn } = useAuth();
  const sectionRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [lang, setLang] = useState<Lang>("te");
  const [byLang, setByLang] = useState<Partial<Record<Lang, CaptionLine[]>>>({});
  const [missing, setMissing] = useState<string[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [timeSec, setTimeSec] = useState(0);
  const [shouldLoadVideo, setShouldLoadVideo] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [draftText, setDraftText] = useState("");
  const [reduceMotion, setReduceMotion] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  const hideControlsTimer = useRef<number | null>(null);
  const textBtnRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const [truncated, setTruncated] = useState<Record<number, boolean>>({});

  const sample = useMemo(() => {
    if (selectedSampleId) return SAMPLE_CONFIGS.find((s) => s.id === selectedSampleId) ?? SAMPLE_CONFIGS[0];
    return SAMPLE_CONFIGS[0];
  }, [selectedSampleId]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduceMotion(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const v = videoRef.current;
        if (entry.isIntersecting) {
          setShouldLoadVideo(true);
          if (v && v.getAttribute("src") && v.paused) { void v.play().catch(() => {}); }
        } else {
          // Pause and unload to avoid offscreen buffering/CPU.
          if (v) {
            v.pause();
            if (v.getAttribute("src")) {
              v.removeAttribute("src");
              v.load();
            }
          }
          setShouldLoadVideo(false);
        }
      },
      { threshold: 0.01, rootMargin: "120px 0px 120px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!shouldLoadVideo) return;
    const v = videoRef.current;
    if (!v) return;
    if (!v.getAttribute("src")) {
      v.src = sample.video;
      v.preload = "metadata";
      v.load();
    }
    const p = v.play();
    if (p && typeof p.catch === "function") p.catch(() => {});
  }, [shouldLoadVideo, sample.video]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const missingFiles: string[] = [];
      const next: Partial<Record<Lang, CaptionLine[]>> = {};
      // Try single-file schema
      const singleFile = `/samples/captions/${sample.id}.editor.json`;
      try {
        const res = await fetch(singleFile, { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as unknown;
          (Object.keys(sample.files) as Lang[]).forEach((l) => {
            const lines = extractLangFromNewSchema(data, l);
            if (lines) next[l] = lines;
          });
        }
      } catch { /* fallback */ }

      await Promise.all((Object.keys(sample.files) as Lang[]).map(async (l) => {
        if (next[l]) return;
        const file = sample.files[l];
        if (!file) return;
        try {
          const res = await fetch(file, { cache: "no-store" });
          if (!res.ok) { missingFiles.push(file); return; }
          const data = (await res.json()) as unknown;
          const lines = normalizeToLines(data);
          if (!lines) { missingFiles.push(file); return; }
          next[l] = lines;
        } catch { missingFiles.push(file); }
      }));

      if (cancelled) return;
      setByLang(next);
      const loadedKeys = (Object.keys(next) as Lang[]).filter((k) => (next[k]?.length ?? 0) > 0);
      const actuallyMissing = missingFiles.filter((f) => {
        const entry = (Object.entries(sample.files) as Array<[Lang, string | undefined]>).find(([, path]) => path === f);
        if (!entry) return true;
        return !next[entry[0]]?.length;
      });
      setMissing(actuallyMissing);
      setLoadError(loadedKeys.length === 0 ? "Captions couldn't load. Check that the sample caption files are available, then refresh." : null);
      setEditingIndex(null);
    })();
    return () => { cancelled = true; };
  }, [sample]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onTime = () => setTimeSec(v.currentTime);
    const onPlay = () => setPlaying(true);
    const onPause = () => { setPlaying(false); setShowControls(true); };
    v.addEventListener("timeupdate", onTime);
    v.addEventListener("play", onPlay);
    v.addEventListener("pause", onPause);
    return () => {
      v.removeEventListener("timeupdate", onTime);
      v.removeEventListener("play", onPlay);
      v.removeEventListener("pause", onPause);
    };
  }, []);

  const revealControls = () => {
    setShowControls(true);
    if (hideControlsTimer.current) window.clearTimeout(hideControlsTimer.current);
    const coarse = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;
    if (coarse) return;
    hideControlsTimer.current = window.setTimeout(() => { if (videoRef.current && !videoRef.current.paused) setShowControls(false); }, 1500);
  };
  useEffect(() => () => { if (hideControlsTimer.current) window.clearTimeout(hideControlsTimer.current); }, []);

  const availableLangs = LANGS.filter((l) => Boolean(sample.files[l.id]));
  const langLabel = (id: Lang) => {
    if (languageSelectorVariant !== "pill") return (LANGS.find((l) => l.id === id)?.label ?? id);
    if (id === "te") return "Telugu";
    if (id === "tg") return "Tenglish";
    if (id === "en") return "English";
    return "Mixed";
  };
  const lines = useMemo(() => byLang[lang] ?? byLang.te ?? byLang.tg ?? byLang.en ?? byLang.mixed ?? [], [byLang, lang]);
  const activeIndex = useMemo(() => {
    const idx = lines.findIndex((l) => timeSec >= l.start && timeSec < l.end);
    if (idx >= 0) return idx;
    let last = -1;
    for (let i = 0; i < lines.length; i++) { if (timeSec >= lines[i].start) last = i; }
    return last;
  }, [lines, timeSec]);
  // Keep preview and row window consistent during gaps: use last-started line.
  const activeLine = activeIndex >= 0 ? lines[activeIndex] : null;
  const activeLang = LANGS.find((l) => l.id === lang) ?? LANGS[0];

  const windowStart = useMemo(() => {
    if (lines.length <= 5) return 0;
    if (activeIndex <= 0) return 0;
    if (activeIndex >= lines.length - 1) return Math.max(0, lines.length - 5);
    return Math.min(Math.max(0, activeIndex - 2), lines.length - 5);
  }, [activeIndex, lines.length]);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      const next: Record<number, boolean> = {};
      for (const [k, el] of Object.entries(textBtnRefs.current)) {
        if (!el) continue;
        const idx = Number(k);
        next[idx] = el.scrollHeight - el.clientHeight > 2 || el.scrollWidth - el.clientWidth > 2;
      }
      setTruncated((prev) => {
        const keys = Object.keys(next);
        const prevKeys = Object.keys(prev);
        if (keys.length === prevKeys.length && keys.every((key) => prev[Number(key)] === next[Number(key)])) return prev;
        return next;
      });
    });
    return () => window.cancelAnimationFrame(id);
  }, [lines, lang, windowStart, activeIndex]);

  const seekToLine = (line: CaptionLine) => {
    const v = videoRef.current;
    if (!v) return;
    if (!v.getAttribute("src")) {
      setShouldLoadVideo(true);
      v.src = sample.video;
      v.load();
    }
    v.currentTime = line.start;
    void v.play().catch(() => {});
  };

  const focusTextButton = (index: number) => {
    window.requestAnimationFrame(() => { textBtnRefs.current[index]?.focus(); });
  };

  const commitEdit = (index: number) => {
    setByLang((prev) => {
      const arr = prev[lang];
      if (!arr) return prev;
      const nextArr = arr.map((l, i) => (i === index ? { ...l, text: draftText } : l));
      return { ...prev, [lang]: nextArr };
    });
    setEditingIndex(null);
    focusTextButton(index);
  };

  const cancelEdit = (index: number) => {
    setEditingIndex(null);
    focusTextButton(index);
  };

  const openInEditor = () => {
    const now = new Date().toISOString();
    const selectedFile = sample.files[lang];
    const modeByLang = { te: "transcribe", en: "translate", tg: "translit", mixed: "codemix" } as const;
    const languageCodeByLang = { te: "te-IN", en: "en-IN", tg: "te-IN", mixed: "te-IN" } as const;
    const handoff: ProjectHandoff = {
      projectId: `sample-${sample.id}-${lang}`,
      projectType: "sample",
      sampleId: sample.id,
      sampleCaptionsFile: selectedFile,
      sampleMode: modeByLang[lang],
      sampleLanguageCode: languageCodeByLang[lang],
      name: `${sample.id === "demo" ? "Demo" : sample.id} (${LANGS.find((l) => l.id === lang)?.name ?? lang})`,
      createdAt: now,
      updatedAt: now,
      fileName: sample.video.split("/").pop() || "sample.mp4",
      mediaKind: "video",
    };
    if (!isSignedIn) {
      writePendingHandoff(handoff);
      setShowAuthPrompt(true);
      return;
    }
    writeActiveProject(handoff);
    router.push("/editor");
  };

  const togglePlay = async () => {
    const v = videoRef.current;
    if (!v) return;
    if (!v.getAttribute("src")) {
      setShouldLoadVideo(true);
      v.src = sample.video;
      v.load();
    }
    if (v.paused) { try { await v.play(); revealControls(); } catch { /* ignore */ } } else { v.pause(); }
  };

  return (
    <div ref={sectionRef} className={styles.sampleEditorSection}>
      <div className={styles.sampleEditorGrid}>
        <div className={styles.sampleEditorPreviewCol}>
          <div className={`${styles.sampleSlide} ${styles.sampleEditorFrame}`} data-paused={!playing ? "true" : "false"} data-showcontrols={showControls ? "true" : "false"} onPointerDown={revealControls}>
            <video
              ref={videoRef}
              className={styles.sampleSlideVideo}
              src={shouldLoadVideo ? sample.video : undefined}
              poster={DEMO_POSTER}
              playsInline
              muted={muted}
              loop
              preload={shouldLoadVideo ? "metadata" : "none"}
              onClick={() => { void togglePlay(); }}
              onError={() => {
                const v = videoRef.current;
                if (!v?.getAttribute("src")) return;
                setLoadError(`Video couldn't load (${sample.video}). Check the file and refresh.`);
              }}
            />
            <div className={styles.sampleEditorCaptionLayer}>
              {activeLine ? (
                <div className={styles.sampleEditorCaptionText}>
                  <span className={styles.sampleEditorCaptionInner}>{activeLine.text}</span>
                </div>
              ) : null}
            </div>
            <button type="button" className={`${styles.samplePlayBtn} ${styles.sampleEditorPlayBtn}`} aria-label={playing ? "Pause sample video" : "Play sample video"} onClick={(e) => { e.stopPropagation(); void togglePlay(); }}>
              {playing ? <Pause size={20} /> : <Play size={20} fill="currentColor" />}
            </button>
            <button type="button" className={styles.sampleEditorMuteBtn} aria-label={muted ? "Unmute sample video" : "Mute sample video"} onClick={(e) => { e.stopPropagation(); setMuted((m) => !m); }}>
              {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
          </div>
        </div>

        <div className={styles.sampleEditorControls}>
          {showHeading ? <h2 className={styles.sampleEditorHeading}>Try the sample</h2> : null}

          <div className={`${styles.sampleEditorLangRow} ${languageSelectorVariant === "pill" ? styles.sampleEditorLangRowPill : ""}`} role="radiogroup" aria-label="Caption language">
            {availableLangs.map((l) => (
              <button
                key={l.id}
                type="button"
                role="radio"
                aria-checked={lang === l.id}
                className={`${languageSelectorVariant === "pill" ? styles.sampleEditorLangPill : styles.sampleEditorLangBtn} ${lang === l.id ? (languageSelectorVariant === "pill" ? styles.sampleEditorLangPillActive : styles.sampleEditorLangBtnActive) : ""}`}
                onClick={() => setLang(l.id)}
              >
                {langLabel(l.id)}
              </button>
            ))}
          </div>

          <p className={styles.sampleEditorShowing}>
            Showing: <span className={styles.sampleEditorShowingLang}>{activeLang.name}</span>
          </p>

          {missing.length > 0 ? <div className={styles.sampleEditorMissing} role="status">Some caption files couldn’t load ({missing.length}). The available languages are still shown.</div> : null}
          {loadError ? <p className={styles.sampleEditorMissing} role="alert">{loadError}</p> : null}

          <div className={styles.sampleEditorLines} aria-label="Caption lines">
            <p className={styles.sampleEditorEditHint}>Double-click text to edit. Enter saves, Esc cancels.</p>
            {lines.length === 0 ? (
              <div className={styles.sampleEditorLine}><p className={styles.sampleEditorMuted}>No captions loaded (placeholder).</p></div>
            ) : (
              <div className={styles.sampleEditorLinesViewport}>
                <div
                  className={`${styles.sampleEditorLinesTrack} ${reduceMotion ? styles.sampleEditorLinesTrackNoMotion : ""}`}
                  style={{ transform: `translateY(-${windowStart * ROW_STEP}px)` }}
                >
                  {lines.map((line, index) => {
                    const isCurrent = index === activeIndex;
                    return (
                      <div
                        key={`${lang}-${index}-${line.start}`}
                        className={`${styles.sampleEditorLine} ${isCurrent ? styles.sampleEditorLineCurrent : styles.sampleEditorLineDimmed}`}
                        onClick={() => seekToLine(line)}
                      >
                        <button
                          type="button"
                          className={styles.sampleEditorTimeBtn}
                          onClick={() => seekToLine(line)}
                          aria-label={`Seek to ${line.start.toFixed(1)} seconds, caption line ${index + 1}`}
                        >
                          <span className={styles.sampleEditorTimeText}>{line.start.toFixed(1)} – {line.end.toFixed(1)}s</span>
                        </button>
                        <div className={styles.sampleEditorTextWrap}>
                          {editingIndex === index ? (
                            <input
                              className={styles.sampleEditorTextEdit}
                              value={draftText}
                              autoFocus
                              onChange={(e) => setDraftText(e.target.value)}
                              onBlur={() => commitEdit(index)}
                              onKeyDown={(e) => {
                            if (e.key === "Enter") { e.preventDefault(); commitEdit(index); }
                            if (e.key === "Escape") { e.preventDefault(); cancelEdit(index); }
                          }}
                              onClick={(e) => e.stopPropagation()}
                              onDoubleClick={(e) => e.stopPropagation()}
                              aria-label={`Edit caption line ${index + 1}`}
                            />
                          ) : (
                            <button
                              ref={(el) => { textBtnRefs.current[index] = el; }}
                              type="button"
                              className={`${styles.sampleEditorTextBtn} ${truncated[index] ? styles.sampleEditorTextBtnTruncated : ""}`}
                              onDoubleClick={(e) => { e.stopPropagation(); setEditingIndex(index); setDraftText(line.text); }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === "F2") { e.preventDefault(); e.stopPropagation(); setEditingIndex(index); setDraftText(line.text); }
                              }}
                              onClick={(e) => { e.stopPropagation(); setEditingIndex(index); setDraftText(line.text); }}
                              aria-label={`Edit caption text: ${line.text}`}
                              title={truncated[index] ? "Caption is longer than two lines. Double-click or press Enter/F2 to edit full text." : "Double-click or press Enter/F2 to edit"}
                            >
                              {line.text || <span className={styles.sampleEditorMuted}>Empty</span>}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {showTryInEditor ? (
            <div>
              <button type="button" className={styles.sampleEditorUseOwnBtn} onClick={openInEditor}>Try in editor</button>
            </div>
          ) : null}
        </div>
      </div>
      <AuthPromptModal
        open={showAuthPrompt}
        onClose={() => setShowAuthPrompt(false)}
        title="Sign in to open the editor"
        message="Sign in to open this sample in the editor, customize captions, and export your reel. Your selected sample and language will be ready after sign-in."
        redirectUrl="/editor"
      />
    </div>
  );
}
