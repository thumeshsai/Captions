"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FolderPlus, Play } from "lucide-react";
import { Dropzone } from "@/components/Dropzone";
import { saveMediaSelection } from "@/lib/media/storage";
import { getMediaKind } from "@/lib/media/validate";
import { makeProjectId, readProjects, saveProjectDraft, touchProject, writeActiveProject } from "@/lib/projects/storage";
import type { ProjectRecord } from "@/lib/projects/types";
import { SAMPLE_CARDS, type SampleCardManifest, type SampleCaptionsFile } from "@/lib/samples/manifest";
import { DEFAULT_CAPTION_SETTINGS } from "@/lib/timeline/types";
import type { Cue, WordsPerLine } from "@/lib/subtitles/types";
import type { TranscriptItem } from "@/lib/sarvam/types";
import styles from "./Dashboard.module.css";

type StyleCache = Record<string, { items: TranscriptItem[]; cues: Cue[]; wordsPerLine: WordsPerLine }>;

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

function relativeTime(iso?: string): string {
  if (!iso) return "Recently edited";
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "Recently edited";
  const diff = Date.now() - t;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Edited just now";
  if (mins < 60) return `Edited ${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Edited ${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `Edited ${days}d ago`;
}

function sampleFileName(sample: SampleCardManifest): string {
  return `${sample.id}.mp4`;
}
function cacheKey(fileName: string, languageCode: string, mode: string): string {
  return `${fileName}::${languageCode}::${mode}`;
}

async function fetchAsBlob(url: string): Promise<Blob> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load sample file (${res.status})`);
  return await res.blob();
}
async function probeUrl(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { method: "HEAD" });
    if (res.ok) return true;
    if (res.status === 405) {
      const get = await fetch(url, { method: "GET" });
      return get.ok;
    }
    return false;
  } catch {
    return false;
  }
}

function SamplePreviewVideo({ video, poster }: { video: string; poster?: string }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        setIsVisible(Boolean(entry?.isIntersecting));
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (isVisible) {
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === "function") {
        void playPromise.catch(() => {
          // Autoplay can be blocked by browser policy; keep muted preview fallback.
        });
      }
    } else {
      el.pause();
    }
  }, [isVisible]);

  return (
    <video
      ref={ref}
      className={styles.netflixCardPoster}
      src={video}
      poster={poster}
      muted
      loop
      playsInline
      autoPlay
      preload="metadata"
      aria-hidden="true"
      tabIndex={-1}
    />
  );
}

export function DashboardHome() {
  const router = useRouter();
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [availability, setAvailability] = useState<Record<string, boolean>>({});
  const [cardStatus, setCardStatus] = useState<Record<string, "idle" | "loading" | "error">>({});
  const [cardError, setCardError] = useState<Record<string, string | null>>({});
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  useEffect(() => {
    try {
      const items = readProjects()
        .filter((p) => !p.hiddenFromRecent)
        .sort((a, b) => new Date(b.lastEditedAt ?? b.updatedAt).getTime() - new Date(a.lastEditedAt ?? a.updatedAt).getTime())
        .slice(0, 2);
      queueMicrotask(() => setProjects(items));
    } catch {
      // ignore localStorage read failures
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const entries = await Promise.all(
        SAMPLE_CARDS.map(async (sample) => {
          const ok = await probeUrl(sample.video);
          return [sample.id, ok] as const;
        }),
      );
      if (cancelled) return;
      // Only mark false when probe definitively failed; leave unknown as available.
      setAvailability((prev) => {
        const next = { ...prev };
        for (const [id, ok] of entries) next[id] = ok;
        return next;
      });
    })();
    return () => { cancelled = true; };
  }, []);

  const handleUploadSelect = async (file: File, durationSec: number) => {
    const kind = getMediaKind(file);
    if (!kind) return;

    setUploadError(null);
    const now = new Date().toISOString();
    const project = {
      projectId: makeProjectId(),
      projectType: "upload" as const,
      name: file.name.replace(/\.[^.]+$/, "") || "Untitled project",
      createdAt: now,
      updatedAt: now,
      fileName: file.name,
      mediaKind: kind,
      durationSec,
    };

    try {
      await saveMediaSelection(
        { name: file.name, type: file.type, blob: file, durationSec, kind },
        project.projectId,
      );
      writeActiveProject(project);
      touchProject(project);
      router.push("/editor");
    } catch (cause) {
      setUploadError(
        cause instanceof Error
          ? `Could not save your video: ${cause.message}`
          : "Could not save your video locally. Please try again.",
      );
    }
  };

  const openSample = async (sample: SampleCardManifest) => {
    if (cardStatus[sample.id] === "loading") return;
    // allow attempt even if probe was inconclusive; actual fetch will show error if missing

    setCardError((s) => ({ ...s, [sample.id]: null }));
    setCardStatus((s) => ({ ...s, [sample.id]: "loading" }));

    const projectId = makeProjectId();
    const now = new Date().toISOString();
    const fileName = sampleFileName(sample);

    try {
      const [videoBlob, captionsRes] = await Promise.all([
        fetchAsBlob(sample.video),
        fetch(sample.captions, { cache: "force-cache" }),
      ]);
      if (!captionsRes.ok) throw new Error(`Could not load sample captions (${captionsRes.status}).`);
      const captions = (await captionsRes.json()) as SampleCaptionsFile;
      if (!captions || !Array.isArray(captions.items) || !Array.isArray(captions.cues)) {
        throw new Error("Sample captions file is invalid.");
      }
      const wordsPerLine = captions.wordsPerLine === 1 || captions.wordsPerLine === 2 || captions.wordsPerLine === 3 ? captions.wordsPerLine : 3;

      let durationSec = sample.durationSec;
      if (!Number.isFinite(durationSec) || durationSec <= 0) {
        durationSec = await new Promise<number>((resolve) => {
          const tempUrl = URL.createObjectURL(videoBlob);
          const video = document.createElement("video");
          video.preload = "metadata";
          video.onloadedmetadata = () => {
            const d = Number.isFinite(video.duration) ? video.duration : 0;
            URL.revokeObjectURL(tempUrl);
            resolve(d);
          };
          video.onerror = () => { URL.revokeObjectURL(tempUrl); resolve(0); };
          video.src = tempUrl;
        });
      }

      const file = new File([videoBlob], fileName, { type: videoBlob.type || "video/mp4" });
      await saveMediaSelection({ name: file.name, type: file.type, blob: file, durationSec, kind: "video" }, projectId);

      const key = cacheKey(file.name, sample.languageCode, sample.mode);
      const styleCache: StyleCache = { [key]: { items: captions.items, cues: captions.cues, wordsPerLine } };

      saveProjectDraft({
        version: 1,
        projectId,
        projectType: "sample",
        name: sample.title,
        createdAt: now,
        updatedAt: now,
        status: "sample",
        fileName: file.name,
        mediaKind: "video",
        durationSec,
        languageCode: sample.languageCode,
        mode: sample.mode,
        wordsPerLine,
        keyterms: "",
        addBom: false,
        cues: captions.cues,
        transcriptItems: captions.items,
        transcriptMeta: { fileName: file.name, mode: sample.mode, languageCode: sample.languageCode },
        styleCache,
        captionSettings: DEFAULT_CAPTION_SETTINGS,
        waveformPeaks: [],
        exportStatus: "none",
        hasUnexportedChanges: false,
        lastSavedAt: now,
      });

      const project = {
        projectId,
        projectType: "sample" as const,
        sampleId: sample.id,
        name: sample.title,
        createdAt: now,
        updatedAt: now,
        fileName: file.name,
        mediaKind: "video" as const,
        durationSec,
      };
      writeActiveProject(project);
      touchProject(project);
      if (mountedRef.current) router.push("/editor");
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not open this sample.";
      if (mountedRef.current) {
        setCardStatus((s) => ({ ...s, [sample.id]: "error" }));
        setCardError((s) => ({ ...s, [sample.id]: message }));
      }
    }
  };

  return (
    <div className={styles.homeRoot}>
      <Dropzone
        hasSelection={false}
        variant="hero"
        onSelect={(file, durationSec) => {
          void handleUploadSelect(file, durationSec);
        }}
      />
      {uploadError ? <p role="alert" className={styles.uploadError}>{uploadError}</p> : null}

      <div className={styles.contentRows}>
        <section className={styles.rowBlock} aria-labelledby="samples-row-title">
          <div className={styles.rowHead}>
            <h2 id="samples-row-title" className={styles.rowTitle}>Try a sample first</h2>
            <Link href="/dashboard/samples" className={styles.browseAllLink}>Browse all</Link>
          </div>
          <div className={styles.sampleCardsRow}>
            {SAMPLE_CARDS.map((sample) => {
              const isMissing = availability[sample.id] === false;
              const isLoading = cardStatus[sample.id] === "loading";
              const error = cardError[sample.id];
              return (
                <div key={sample.id} style={{ minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column" }}>
                  <button
                    type="button"
                    className={styles.netflixCard}
                    aria-label={isMissing ? `${sample.title} sample unavailable` : `Open ${sample.title} sample, ${sample.description}, ${formatDuration(sample.durationSec)}`}
                    aria-disabled={isLoading}
                    aria-busy={isLoading}
                    disabled={isLoading}
                    onClick={() => { void openSample(sample); }}
                  >
                    <div className={styles.netflixCardMedia} aria-hidden="true">
                      <SamplePreviewVideo video={sample.video} poster={sample.poster} />
                    </div>
                    <div className={styles.netflixCardGradient} aria-hidden="true" />
                    <span className={styles.netflixDuration}>{formatDuration(sample.durationSec)}</span>
                    {isMissing ? <span className={styles.netflixComingSoon}>Check file</span> : null}
                    {isLoading ? <span className={styles.netflixComingSoon}>Loading...</span> : null}
                    <span className={styles.netflixPlay} aria-hidden="true"><Play size={18} fill="currentColor" /></span>
                    <div className={styles.netflixCopy}>
                      <p className={styles.netflixTitle}>{sample.title}</p>
                      <p className={styles.netflixDesc}>{sample.description}</p>
                    </div>
                  </button>
                  {error ? (
                    <p role="alert" style={{ margin: "6px 0 0", color: "#FFB0A8", fontSize: 11, lineHeight: 1.35 }}>
                      {error}{" "}
                      <button type="button" onClick={() => { void openSample(sample); }} style={{ border: 0, background: "transparent", color: "#F4A623", font: "inherit", cursor: "pointer", padding: 0, textDecoration: "underline" }}>Retry</button>
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>

        <section className={`${styles.rowBlock} ${styles.projectsHideMobile}`} aria-labelledby="projects-row-title">
          <div className={styles.rowHead}>
            <h2 id="projects-row-title" className={styles.rowTitle}>My Projects</h2>
            <Link href="/dashboard/projects" className={styles.browseAllLink}>View all</Link>
          </div>
          <div className={styles.projectsPanel}>
            {projects.length > 0 ? (
              projects.map((project) => (
                <Link key={project.projectId} href="/dashboard/projects" className={styles.projectMiniCard}>
                  <div className={styles.projectMiniThumb} aria-hidden="true">
                    {project.thumbnailDataUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={project.thumbnailDataUrl} alt="" />
                    ) : (
                      <FolderPlus size={20} />
                    )}
                  </div>
                  <div className={styles.projectMiniBody}>
                    <p className={styles.projectMiniTitle}>{project.name || "Untitled project"}</p>
                    <p className={styles.projectMiniMeta}>{relativeTime(project.lastEditedAt ?? project.updatedAt)}</p>
                    <span className={styles.projectMiniChip}>{project.selectedOutputStyle ?? "Draft"}</span>
                  </div>
                </Link>
              ))
            ) : (
              <div className={styles.emptyProjects}>
                <FolderPlus size={24} className={styles.emptyProjectsIcon} aria-hidden="true" />
                <p className={styles.emptyProjectsTitle}>No projects yet</p>
                <p className={styles.emptyProjectsText}>Your captioned reels appear here so you can pick up where you left off.</p>
              </div>
            )}
          </div>
        </section>
      </div>

      <div className={styles.projectsLinkRow}>
        <span className={styles.rowTitle} style={{ fontSize: 14 }}>My Projects</span>
        <Link href="/dashboard/projects" className={styles.browseAllLink}>View all</Link>
      </div>
    </div>
  );
}
