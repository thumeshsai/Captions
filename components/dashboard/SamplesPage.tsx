"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PlayCircle } from "lucide-react";
import { SAMPLE_PROJECTS } from "@/lib/samples/manifest";
import { touchProject, writeActiveProject } from "@/lib/projects/storage";
import { captureVideoFrame } from "@/lib/media/captureVideoFrame";
import styles from "./Dashboard.module.css";

function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

function SampleThumb({ video, poster, title }: { video: string; poster?: string; title: string }) {
  const [autoPoster, setAutoPoster] = useState<string | null>(null);

  useEffect(() => {
    if (poster) return;
    let cancelled = false;
    void captureVideoFrame(video, 0.2)
      .then((dataUrl) => { if (!cancelled) setAutoPoster(dataUrl); })
      .catch(() => { /* ignore - fallback icon remains */ });
    return () => { cancelled = true; };
  }, [video, poster]);

  const src = poster || autoPoster;
  if (!src) return <PlayCircle size={34} aria-hidden="true" />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={`${title} thumbnail`} />;
}

export function SamplesPage() {
  const router = useRouter();

  const openSample = (sampleId: string) => {
    const sample = SAMPLE_PROJECTS.find((s) => s.id === sampleId);
    if (!sample) return;
    const now = new Date().toISOString();
    const project = {
      projectId: `sample-${sample.id}`,
      projectType: "sample" as const,
      name: sample.title,
      createdAt: now,
      updatedAt: now,
      sampleId: sample.id,
      fileName: `${sample.title}.mp4`,
      mediaKind: "video" as const,
      durationSec: sample.durationSec,
    };
    writeActiveProject(project);
    touchProject(project);
    router.push("/editor");
  };

  return (
    <>
      <section className={styles.welcome}>
        <p className={styles.eyebrow}>Gallery</p>
        <h1 className={styles.heading}>Sample Videos</h1>
        <p className={styles.subheading}>Explore pre-captioned demos. Samples open with saved captions and never use AI credits.</p>
      </section>

      <section className={styles.section} aria-label="Sample video gallery">
        {SAMPLE_PROJECTS.length === 0 ? (
          <div className={styles.emptyState}>
            <p className={styles.emptyTitle}>No sample videos configured yet</p>
            <p>Add real sample assets and pre-generated caption data in <code>lib/samples/manifest.ts</code>. Sample projects are data-driven and will appear here automatically.</p>
          </div>
        ) : (
          <div className={styles.sampleGrid}>
            {SAMPLE_PROJECTS.map((sample) => {
              const posterSrc = sample.poster;
              return (
                <article key={sample.id} className={styles.sampleCard}>
                  <button type="button" className={styles.sampleThumb} onClick={() => openSample(sample.id)} aria-label={`Open ${sample.title} sample`}>
                    <SampleThumb video={sample.video} poster={posterSrc} title={sample.title} />
                    <span className={styles.sampleDuration}>{formatDuration(sample.durationSec)}</span>
                  </button>
                  <div className={styles.sampleBody}>
                    <h3 className={styles.sampleTitle}>{sample.title}</h3>
                    {sample.description ? <p className={styles.cardDesc}>{sample.description}</p> : null}
                    <div className={styles.sampleMeta}>
                      <span className={styles.metaChip}>{sample.languageCode}</span>
                      <span className={styles.metaChip}>{sample.mode}</span>
                      <span className={styles.metaChip}>Pre-captioned</span>
                    </div>
                    <div style={{ display: "flex", gap: 10, marginTop: 4, flexWrap: "wrap" }}>
                      <button type="button" className={styles.openBtn} onClick={() => openSample(sample.id)}>Open in Editor</button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
