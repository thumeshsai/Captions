"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { useAuth, Show, UserButton } from "@clerk/nextjs";
import { ArrowRight, Moon, Sun } from "lucide-react";
import { DashboardFooter } from "@/components/dashboard/DashboardFooter";
import { SampleEditorSection } from "@/components/dashboard/SampleEditorSection";
import { DeferredSection } from "@/components/dashboard/DeferredSection";
import { VideoPreview } from "@/components/VideoPreview";
import { CaptionOverlay } from "@/components/CaptionOverlay";
import { CAPTION_STYLE_PRESETS, DEFAULT_CAPTION_SETTINGS, type CaptionSettings } from "@/lib/timeline/types";
import type { Cue } from "@/lib/subtitles/types";
import styles from "./Landing.module.css";

const HERO_VIDEO = "/samples/Roman1.mp4";
const HERO_CAPTIONS = "/samples/Roman.json";



function presetToSettings(presetId: string): CaptionSettings {
  const preset = CAPTION_STYLE_PRESETS.find((p) => p.id === presetId) ?? CAPTION_STYLE_PRESETS[0];
  const base = DEFAULT_CAPTION_SETTINGS as unknown as Record<string, unknown>;
  const p = preset as unknown as Record<string, unknown>;
  return {
    ...base,
    captionStyle: preset.id,
    font: preset.font,
    fontSize: preset.fontSize,
    position: preset.position,
    animation: preset.animation,
    highlightColor: preset.highlightColor,
    textColor: preset.textColor,
    activeTextColor: (p.activeTextColor as string | undefined) ?? preset.highlightColor,
    captionBg: (p.captionBg as string | undefined) ?? (base.captionBg as string | undefined),
    strokeColor: (p.strokeColor as string | undefined) ?? (base.strokeColor as string | undefined),
    weight: (p.weight as number | undefined) ?? (base.weight as number | undefined),
    uppercase: (p.uppercase as boolean | undefined) ?? (base.uppercase as boolean | undefined),
  } as unknown as CaptionSettings;
}

type CaptionStyleOverrides = Partial<Pick<
  CaptionSettings,
  "fontSize" | "position" | "font" | "highlightColor" | "wordHighlight" | "captionStyle" | "animation" | "textColor" | "outlineColor" | "outlineWidth" | "shadowBlur" | "shadowColor" | "shadowOffsetY" | "background"
>> & {
  captionBg?: string;
  activeTextColor?: string;
  strokeColor?: string;
  weight?: number;
  uppercase?: boolean;
};

function useSampleCues(url: string) {
  const [cues, setCues] = useState<Cue[]>([]);
  const [style, setStyle] = useState<CaptionStyleOverrides | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { cues?: Cue[]; style?: CaptionStyleOverrides; captionStyle?: CaptionStyleOverrides; settings?: CaptionStyleOverrides };
        if (cancelled) return;
        const next = Array.isArray(data.cues) ? data.cues.filter((c) => c && typeof c.text === "string") : [];
        setCues(next);
        const rawStyle = (data.style ?? data.captionStyle ?? data.settings) as CaptionStyleOverrides | undefined;
        // Also accept top-level style fields for convenience.
        const topLevel: CaptionStyleOverrides = {};
        const d = data as unknown as Record<string, unknown>;
        for (const k of ["captionBg", "backgroundColor", "bgColor", "background", "textColor", "highlightColor", "activeTextColor", "font", "fontSize", "position", "animation", "wordHighlight"]) {
          if (k in d) (topLevel as Record<string, unknown>)[k] = d[k];
        }
        const mergedStyle = { ...topLevel, ...(rawStyle && typeof rawStyle === "object" ? rawStyle : {}) };
        setStyle(Object.keys(mergedStyle).length > 0 ? mergedStyle : null);
      } catch {}
    })();
    return () => { cancelled = true; };
  }, [url]);
  return { cues, style };
}

function HeroPreview() {
  const { cues, style } = useSampleCues(HERO_CAPTIONS);
  const [captionsOn, setCaptionsOn] = useState(true);
  const settings = useMemo(() => {
    const base = presetToSettings("serif-story") as unknown as Record<string, unknown>;
    const raw = (style ?? {}) as Record<string, unknown>;
    const merged: Record<string, unknown> = { ...base, fontSize: 40, ...raw };
    // Allow simple JSON bg fields (captionBg/backgroundColor/bgColor) to drive the renderer background.
    if (!merged.background || (merged.background as { type?: string }).type === "none") {
      const bg = (raw.captionBg ?? raw.backgroundColor ?? raw.bgColor ?? merged.captionBg) as unknown;
      if (typeof bg === "string" && bg.trim()) {
        merged.background = { type: "solid", color: bg };
      }
    }
    return merged as unknown as CaptionSettings;
  }, [style]);

  return (
    <div className={styles.heroPreview} data-reveal>
      <div className={styles.previewTop}>
        <div className={styles.previewMeta}>
          <span className={styles.previewMetaDot} aria-hidden="true" />
          <span className={styles.previewMetaText}>Roman (Tenglish)</span>
          <span className={styles.previewMetaTime}>word-timed</span>
        </div>
        <div className={styles.toggleGroup} role="group" aria-label="Caption preview">
          <button
            type="button"
            className={`${styles.toggleBtn} ${!captionsOn ? styles.toggleBtnActive : ""}`}
            aria-pressed={!captionsOn}
            onClick={() => setCaptionsOn(false)}
          >
            Captions off
          </button>
          <button
            type="button"
            className={`${styles.toggleBtn} ${captionsOn ? styles.toggleBtnActive : ""}`}
            aria-pressed={captionsOn}
            onClick={() => setCaptionsOn(true)}
          >
            Captions on
          </button>
        </div>
      </div>
      <div className={styles.heroPlayer}>
        <VideoPreview
          src={HERO_VIDEO}
          ariaLabel="Roman (Tenglish) sample with optional captions"
          cues={captionsOn ? cues : []}
          captionSettings={settings}
        />
      </div>
    </div>
  );
}

function StyleShowcase() {
  const presets = CAPTION_STYLE_PRESETS;
  const [index, setIndex] = useState(0);
  const [lang, setLang] = useState<"tanglish" | "telugu" | "english">("tanglish");
  const [paused, setPaused] = useState(false);

  const FALLBACK_TELUGU: Cue[] = [
    { id: "fb-te-1", start: 0, end: 1.4, text: "?? ????????", words: [{ text: "??", start: 0, end: 0.5 }, { text: "????????", start: 0.5, end: 1.4 }] },
    { id: "fb-te-2", start: 1.4, end: 2.8, text: "??????? ???????????", words: [{ text: "???????", start: 1.4, end: 2.0 }, { text: "???????????", start: 2.0, end: 2.8 }] },
  ];
  const FALLBACK_TENGLISH: Cue[] = [
    { id: "fb-tg-1", start: 0, end: 1.4, text: "Mee video ki", words: [{ text: "Mee", start: 0, end: 0.4 }, { text: "video", start: 0.4, end: 0.9 }, { text: "ki", start: 0.9, end: 1.4 }] },
    { id: "fb-tg-2", start: 1.4, end: 2.8, text: "clear captions", words: [{ text: "clear", start: 1.4, end: 2.0 }, { text: "captions", start: 2.0, end: 2.8 }] },
  ];
  const telugu = useSampleCues("/samples/captions/Demo-Native.json");
  const tanglish = useSampleCues("/samples/captions/Demo-Roman.json");
  const english = useSampleCues("/samples/captions/english.json");
  const FALLBACK_ENGLISH: Cue[] = [
    { id: "fb-en-1", start: 0, end: 1.4, text: "Clear captions", words: [{ text: "Clear", start: 0, end: 0.7 }, { text: "captions", start: 0.7, end: 1.4 }] },
    { id: "fb-en-2", start: 1.4, end: 2.8, text: "for your video", words: [{ text: "for", start: 1.4, end: 1.8 }, { text: "your", start: 1.8, end: 2.2 }, { text: "video", start: 2.2, end: 2.8 }] },
  ];
  const sourceCues = lang === "telugu" ? telugu.cues : lang === "english" ? english.cues : tanglish.cues;
  const cues = sourceCues.length ? sourceCues : (lang === "telugu" ? FALLBACK_TELUGU : lang === "english" ? FALLBACK_ENGLISH : FALLBACK_TENGLISH);

  const count = presets.length;
  const safeIndex = ((index % count) + count) % count;
  const prevIndex = (safeIndex - 1 + count) % count;
  const nextIndex = (safeIndex + 1) % count;
  const preset = presets[safeIndex];
  const settings = useMemo(() => presetToSettings(preset.id), [preset.id]);
  const previewSettings = useMemo(() => {
    const s = settings as unknown as Record<string, unknown>;
    const box = (s.box && typeof s.box === "object") ? (s.box as Record<string, unknown>) : {};
    return { ...s, position: "bottom", box: { ...box, cx: 0.5, cy: 0.92 } } as unknown as CaptionSettings;
  }, [settings]);

  const autoPaused = paused;

  useEffect(() => {
    if (autoPaused) return;
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % count);
    }, 1000);
    return () => window.clearInterval(id);
  }, [autoPaused, count, safeIndex]);

  const goPrev = () => setIndex((i) => (i - 1 + count) % count);
  const goNext = () => setIndex((i) => (i + 1) % count);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowUp") { e.preventDefault(); goPrev(); }
    if (e.key === "ArrowDown") { e.preventDefault(); goNext(); }
  };

  const [previewTime, setPreviewTime] = useState(0);

  useEffect(() => {
    if (!cues.length) return;
    const slice = cues.slice(0, 2);
    const start = slice[0].start ?? 0;
    const end = slice[slice.length - 1].end ?? start + 2;
    const duration = Math.max(0.5, end - start);
    let raf = 0;
    let t0: number | null = null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset preview clock when cues/language change
    setPreviewTime(start);
    const tick = (ts: number) => {
      if (t0 == null) t0 = ts;
      const elapsed = ((ts - t0) / 1000) % duration;
      setPreviewTime(start + elapsed);
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [cues, lang]);

  return (
    <div className={styles.styleDial}>
      <div className={styles.styleDialVideoWrap} data-reveal>
        <div className={styles.styleDialFrame}>
          {/* eslint-disable-next-line @next/next/no-img-element -- static local sample frame with explicit container sizing */}
          <img
            src="/samples/Me.jpeg"
            alt="Man speaking into a podcast microphone"
            className={styles.styleDialImage}
          />
          <div className={styles.styleDialCaption}>
            <CaptionOverlay cues={cues} timeSec={previewTime} settings={previewSettings} />
          </div>
        </div>
      </div>

      <div className={styles.styleDialPanel} data-reveal>
        <div className={styles.styleDialUi} onKeyDown={onKeyDown}>
          <button type="button" className={styles.dialArrowBtn} onClick={goPrev} aria-label="Previous style">
            <svg className={styles.dialArrowSvg} viewBox="0 0 18 40" aria-hidden="true" focusable="false">
              <path d="M9 38 L9 4 M3 10 L9 4 L15 10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>

          <div className={styles.dialNames} aria-label="Caption style selector">
            <button type="button" className={styles.dialNamePrev} onClick={goPrev} aria-pressed="false" tabIndex={0}>
              {presets[prevIndex].label}
            </button>
            <button type="button" className={styles.dialNameSelected} aria-pressed="true" aria-current="true">
              {preset.label}
            </button>
            <button type="button" className={styles.dialNameNext} onClick={goNext} aria-pressed="false" tabIndex={0}>
              {presets[nextIndex].label}
            </button>
          </div>

          <button type="button" className={styles.dialArrowBtn} onClick={goNext} aria-label="Next style">
            <svg className={styles.dialArrowSvg} viewBox="0 0 18 40" aria-hidden="true" focusable="false">
              <path d="M9 2 L9 36 M3 30 L9 36 L15 30" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>

          <div className={styles.dialRule} aria-hidden="true" />

          <div className={styles.dialMeta}>
            <p className={styles.dialCounter}>
              {String(safeIndex + 1).padStart(2, "0")} of {count}
            </p>
            <div className={styles.dialMarkers} aria-label={`Style ${safeIndex + 1} of ${count}`}>
              {presets.map((p, i) => (
                <button
                  key={p.id}
                  type="button"
                  className={`${styles.dialMarker} ${i === safeIndex ? styles.dialMarkerActive : ""}`}
                  aria-label={`Show ${p.label}`}
                  aria-pressed={i === safeIndex}
                  onClick={() => setIndex(i)}
                />
              ))}
            </div>
            <p className={styles.dialDescription}>{preset.description}</p>
            <div className={styles.dialLangRow}>
              <div className={styles.dialLangSwitch} role="group" aria-label="Caption language">
                <button type="button" className={`${styles.dialLangBtn} ${lang === "telugu" ? styles.dialLangBtnActive : ""}`} aria-pressed={lang === "telugu"} onClick={() => setLang("telugu")}>Telugu</button>
                <span className={styles.dialLangSep} aria-hidden="true">/</span>
                <button type="button" className={`${styles.dialLangBtn} ${lang === "tanglish" ? styles.dialLangBtnActive : ""}`} aria-pressed={lang === "tanglish"} onClick={() => setLang("tanglish")}>Tenglish</button>
                <span className={styles.dialLangSep} aria-hidden="true">/</span>
                <button type="button" className={`${styles.dialLangBtn} ${lang === "english" ? styles.dialLangBtnActive : ""}`} aria-pressed={lang === "english"} onClick={() => setLang("english")}>English</button>
              </div>
              <button type="button" className={styles.dialPauseBtn} onClick={(e) => { setPaused((p) => !p); e.currentTarget.blur(); }} aria-pressed={paused} aria-label={paused ? "Play auto-advance" : "Pause auto-advance"}>
                {paused ? "Play" : "Pause"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const WORKFLOW = [
  {
    num: "01",
    title: "Upload a reel",
    text: "Start with a short video or audio file. Audio is prepared on your device before transcription.",
    detail: "Video / audio",
  },
  {
    num: "02",
    title: "Generate captions",
    text: "AI transcription creates word-timed captions you can review line by line.",
    detail: "Word-level timing",
  },
  {
    num: "03",
    title: "Edit the timing",
    text: "Fix words, adjust cue timing, and preview the result against the video.",
    detail: "00:00.46 — 00:02.65",
  },
  {
    num: "04",
    title: "Style and export",
    text: "Choose a caption preset, then export SRT/VTT or render the captioned video.",
    detail: "SRT · VTT · video",
  },
] as const;

export function LandingPage() {
  const { isSignedIn } = useAuth();
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    if (window.localStorage.getItem("captionstudio-theme") === "light") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read saved theme after mount to avoid SSR mismatch
      setTheme("light");
    }
  }, []);

  useEffect(() => {
    document.documentElement.dataset.dashboardTheme = theme;
  }, [theme]);

  // Landing is a document-scroll page; globals lock body overflow for app-shell layouts.
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prev = {
      htmlOverflow: html.style.overflow,
      bodyOverflow: body.style.overflow,
      htmlHeight: html.style.height,
      bodyHeight: body.style.height,
    };
    html.style.overflowY = "auto";
    html.style.overflowX = "hidden";
    body.style.overflowY = "auto";
    body.style.overflowX = "hidden";
    html.style.height = "auto";
    body.style.height = "auto";
    return () => {
      html.style.overflow = prev.htmlOverflow;
      body.style.overflow = prev.bodyOverflow;
      html.style.height = prev.htmlHeight;
      body.style.height = prev.bodyHeight;
    };
  }, []);

  useEffect(() => {
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const nodes = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
    if (nodes.length === 0) return;
    if (reduceMotion) {
      nodes.forEach((n) => { n.dataset.revealed = "true"; });
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          (entry.target as HTMLElement).dataset.revealed = "true";
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -8% 0px" });
    nodes.forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, []);

  const toggleTheme = () => {
    const root = document.documentElement;
    root.classList.add("theme-transition");
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    window.localStorage.setItem("captionstudio-theme", next);
    document.documentElement.dataset.dashboardTheme = next;
    window.setTimeout(() => root.classList.remove("theme-transition"), 360);
  };

  const primaryCtaHref = isSignedIn ? "/dashboard" : "/sign-up?redirect_url=%2Fdashboard";
  const primaryCtaLabel = "Get started";
  const signInHref = "/sign-in?redirect_url=%2Fdashboard";

  return (
    <div className={styles.page} data-theme={theme}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/" className={styles.brand} aria-label="CaptionStudio home">
            <span className={styles.brandCaption}>Caption</span>
            <span className={styles.brandStudio}>Studio</span>
          </Link>

          <div className={styles.headerActions}>
            <button
              type="button"
              className={styles.themeToggle}
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            >
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <Show when="signed-out">
              <Link className={styles.signInLink} href={signInHref}>Sign in</Link>
            </Show>
            <Show when="signed-in">
              <UserButton />
            </Show>
            <Link className={styles.primaryBtn} href={primaryCtaHref}>
              {primaryCtaLabel}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <main className={styles.main}>
        <section className={styles.hero} aria-labelledby="hero-heading">
          <div className={styles.heroInner}>
            <div className={styles.heroCopy} data-reveal>
              <p className={styles.eyebrow}>
                <span className={styles.eyebrowLine} aria-hidden="true" />
                <span>CaptionStudio</span>
              </p>
              <h1 id="hero-heading" className={styles.heroTitle}>
                Word-timed captions for reels that speak <span className={styles.heroTitleAccent}>Telugu, English, and Tenglish.</span>
              </h1>
              <p className={styles.heroSub}>
                Transcribe a short video, fix the words and timing, choose a style, and export subtitles that land on beat.
              </p>
              <div className={styles.heroActions}>
                <Link className={styles.primaryBtnLarge} href={primaryCtaHref}>
                  {primaryCtaLabel}
                  <ArrowRight size={18} aria-hidden="true" />
                </Link>
              </div>
              <div className={styles.heroProof} aria-label="Product details">
                <span className={styles.heroProofItem}>Telugu · Tenglish · English</span>
                <span className={styles.heroProofSep} aria-hidden="true">/</span>
                <span className={styles.heroProofItem}>Word-level timing</span>
                <span className={styles.heroProofSep} aria-hidden="true">/</span>
                <span className={styles.heroProofItem}>SRT · VTT · video</span>
              </div>
            </div>
            <HeroPreview />
          </div>
        </section>

        <section id="sample-editor" className={styles.section} aria-labelledby="languages-heading">
          <div className={styles.sectionInnerWide}>
            <div className={styles.sectionHead} data-reveal>
              <p className={styles.sectionLabel}>Language</p>
              <div className={styles.sectionHeadGrid}>
                <h2 id="languages-heading" className={styles.sectionTitle}>One reel. Four caption reads.</h2>
                <p className={styles.sectionSub}>
                  The same sample, the same timing. Switch between Native Telugu, Tenglish (Roman), English, and Mixed to see how the caption reads.
                </p>
              </div>
            </div>
            <DeferredSection className={styles.deferBlock} rootMargin="300px 0px">
              <SampleEditorSection showHeading={false} showTryInEditor={false} languageSelectorVariant="pill" />
            </DeferredSection>
          </div>
        </section>

        <section id="workflow" className={styles.section} aria-labelledby="workflow-heading">
          <div className={styles.sectionInnerWide}>
            <div className={styles.sectionHead} data-reveal>
              <p className={styles.sectionLabel}>Workflow</p>
              <div className={styles.sectionHeadGrid}>
                <h2 id="workflow-heading" className={styles.sectionTitle}>From audio to finished subtitles.</h2>
                <p className={styles.sectionSub}>
                  CaptionStudio keeps the work in one place: generate, review, style, export.
                </p>
              </div>
            </div>
            <div className={styles.workflowGrid}>
              {WORKFLOW.map((step) => (
                <article key={step.num} className={styles.workflowStep} data-reveal>
                  <div className={styles.workflowTop}>
                    <span className={styles.workflowNum}>{step.num}</span>
                    <span className={styles.workflowDetail}>{step.detail}</span>
                  </div>
                  <h3 className={styles.workflowTitle}>{step.title}</h3>
                  <p className={styles.workflowText}>{step.text}</p>
                </article>
              ))}
            </div>
            <div className={styles.editorNote} data-reveal>
              <div className={styles.editorNoteMark} aria-hidden="true">
                <span className={styles.editorNoteBar} />
                <span className={styles.editorNoteBar} />
                <span className={styles.editorNoteBar} />
              </div>
              <p className={styles.editorNoteText}>
                <span className={styles.editorNoteStrong}>Inside the editor:</span> caption list and timing on the left, live preview in the center, style controls on the right, and a timeline below.
              </p>
            </div>
          </div>
        </section>

        <section id="styles" className={styles.stylesSection} aria-labelledby="styles-heading">
          <div className={styles.sectionInnerWide}>
            <div className={styles.sectionHead} data-reveal>
              <p className={styles.sectionLabel}>Style</p>
              <div className={styles.sectionHeadGrid}>
                <h2 id="styles-heading" className={styles.sectionTitle}>The caption style is part of the cut.</h2>
                <p className={styles.sectionSub}>
                  Pick a real preset, see it on a real sample, then fine-tune it in the editor.
                </p>
              </div>
            </div>
            <StyleShowcase />
          </div>
        </section>

        <section className={styles.finalCta} aria-labelledby="final-cta-heading">
          <div className={styles.finalCtaInner} data-reveal>
            <p className={styles.sectionLabel}>Start</p>
            <h2 id="final-cta-heading" className={styles.finalCtaTitle}>Start with a sample. Finish with your own.</h2>
            <p className={styles.finalCtaSub}>
              Open a sample reel, then sign in to upload your video and build your project.
            </p>
            <div className={styles.heroActions}>
              <Link className={styles.primaryBtnLarge} href={primaryCtaHref}>
                {primaryCtaLabel}
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <Link className={styles.secondaryBtnLarge} href={isSignedIn ? "/dashboard" : signInHref}>
                {isSignedIn ? "Go to workspace" : "Sign in"}
              </Link>
            </div>
          </div>
        </section>
      </main>

      <DashboardFooter />
    </div>
  );
}
