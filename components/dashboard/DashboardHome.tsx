"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FolderPlus, Play } from "lucide-react";
import { Dropzone } from "@/components/Dropzone";
import { saveMediaSelection } from "@/lib/media/storage";
import { getMediaKind } from "@/lib/media/validate";
import { makeProjectId, readProjects, touchProject, writeActiveProject } from "@/lib/projects/storage";
import type { ProjectRecord } from "@/lib/projects/types";
import { SAMPLE_CARDS } from "@/lib/samples/manifest";
import { captureVideoFrame } from "@/lib/media/captureVideoFrame";
import styles from "./Dashboard.module.css";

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

function AutoPoster({ video, poster, alt }: { video: string; poster?: string; alt: string }) {
  const [autoPoster, setAutoPoster] = useState<string | null>(null);
  useEffect(() => {
    if (poster) return;
    let cancelled = false;
    void captureVideoFrame(video, 0.2)
      .then((dataUrl) => { if (!cancelled) setAutoPoster(dataUrl); })
      .catch(() => { /* no thumbnail available */ });
    return () => { cancelled = true; };
  }, [video, poster]);
  const src = poster || autoPoster;
  if (!src) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} className={styles.netflixCardPoster} />;
}

export function DashboardHome() {
  const router = useRouter();
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);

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
            {SAMPLE_CARDS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                className={styles.netflixCard}
                aria-label={`${sample.title} sample: ${sample.description}. Coming soon`}
                aria-disabled="true"
                onClick={() => { /* sample assets not present yet */ }}
              >
                <div className={styles.netflixCardMedia} aria-hidden="true">
                  <AutoPoster video={sample.video} poster={sample.poster} alt="" />
                </div>
                <div className={styles.netflixCardGradient} aria-hidden="true" />
                <span className={styles.netflixDuration}>{formatDuration(sample.durationSec)}</span>
                <span className={styles.netflixComingSoon}>Coming soon</span>
                <span className={styles.netflixPlay} aria-hidden="true"><Play size={18} fill="currentColor" /></span>
                <div className={styles.netflixCopy}>
                  <p className={styles.netflixTitle}>{sample.title}</p>
                  <p className={styles.netflixDesc}>{sample.description}</p>
                </div>
              </button>
            ))}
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
