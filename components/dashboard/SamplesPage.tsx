"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Play } from "lucide-react";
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

function AutoPoster({ video, poster, alt }: { video: string; poster?: string; alt: string }) {
  const [autoPoster, setAutoPoster] = useState<string | null>(null);
  useEffect(() => {
    if (poster) return;
    let cancelled = false;
    void captureVideoFrame(video, 0.2)
      .then((dataUrl) => { if (!cancelled) setAutoPoster(dataUrl); })
      .catch(() => { /* ignore */ });
    return () => { cancelled = true; };
  }, [video, poster]);
  const src = poster || autoPoster;
  if (!src) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} className={styles.netflixCardPoster} />;
}

export function SamplesPage() {
  const router = useRouter();
  const carouselRef = useRef<HTMLDivElement | null>(null);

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

  const scrollCarousel = (dir: -1 | 1) => {
    const el = carouselRef.current;
    if (!el) return;
    const amount = Math.max(280, Math.round(el.clientWidth * 0.75));
    el.scrollBy({ left: dir * amount, behavior: "smooth" });
  };

  return (
    <>
      <section className={styles.pageHeaderRow}>
        <div>
          <p className={styles.eyebrow}>Gallery</p>
          <h1 className={styles.heading}>Sample Videos</h1>
          <p className={styles.subheading}>
            {SAMPLE_PROJECTS.length} pre-captioned demos. Open one to see the editor with saved captions — no AI credits used.
          </p>
        </div>
        {SAMPLE_PROJECTS.length > 0 ? (
          <div className={styles.carouselControls}>
            <button type="button" className={styles.carouselBtn} aria-label="Scroll sample videos left" onClick={() => scrollCarousel(-1)}><ChevronLeft size={18} /></button>
            <button type="button" className={styles.carouselBtn} aria-label="Scroll sample videos right" onClick={() => scrollCarousel(1)}><ChevronRight size={18} /></button>
          </div>
        ) : null}
      </section>

      <section className={styles.section} aria-label="Sample video gallery">
        {SAMPLE_PROJECTS.length === 0 ? (
          <div className={styles.emptyState}>
            <p className={styles.emptyTitle}>No sample videos configured yet</p>
            <p>Add real sample assets and pre-generated caption data in <code>lib/samples/manifest.ts</code>. Sample projects are data-driven and will appear here automatically.</p>
          </div>
        ) : (
          <div className={styles.carouselWrap}>
            <div className={styles.sampleCarousel} ref={carouselRef} tabIndex={0} aria-label="Sample videos carousel">
              {SAMPLE_PROJECTS.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  className={`${styles.netflixCard} ${styles.sampleCarouselCard}`}
                  aria-label={`Open ${sample.title} sample, ${sample.description}, ${formatDuration(sample.durationSec)}`}
                  onClick={() => openSample(sample.id)}
                >
                  <div className={styles.netflixCardMedia} aria-hidden="true">
                    <AutoPoster video={sample.video} poster={sample.poster} alt="" />
                  </div>
                  <div className={styles.netflixCardGradient} aria-hidden="true" />
                  <span className={styles.netflixDuration}>{formatDuration(sample.durationSec)}</span>
                  <span className={styles.netflixPlay} aria-hidden="true"><Play size={18} fill="currentColor" /></span>
                  <div className={styles.netflixCopy}>
                    <p className={styles.netflixTitle}>{sample.title}</p>
                    <p className={styles.netflixDesc}>{sample.description}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>
    </>
  );
}
