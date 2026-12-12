"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Pause, Play } from "lucide-react";
import { SAMPLE_PROJECTS } from "@/lib/samples/manifest";
import { writeActiveProject } from "@/lib/projects/storage";
import styles from "./Dashboard.module.css";

const SAMPLE_VIDEOS = [
  { id: "sample-native", src: "/samples/Native.mp4", poster: "/samples/Native.png", label: "Native" },
  { id: "sample-roman", src: "/samples/Roman.mp4", poster: "/samples/Roman.png", label: "Roman" },
  { id: "sample-mixed", src: "/samples/Mixed.mp4", poster: "/samples/Mixed.png", label: "Mixed" },
  { id: "sample-english", src: "/samples/English.mp4", poster: "/samples/English.png", label: "English" },
];

type VideoState = "playing" | "paused";

export function SampleReelsCarousel() {
  const router = useRouter();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const setRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const videoRefs = useRef<Array<HTMLVideoElement | null>>([]);
  const posRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const lastRef = useRef<number | null>(null);
  const [pausedByHover, setPausedByHover] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [videoStates, setVideoStates] = useState<Record<string, VideoState>>({});
  const [visibleKeys, setVisibleKeys] = useState<Record<string, boolean>>({});
  const manualPauseRef = useRef<Record<string, boolean>>({});

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const shouldRun = !reducedMotion && !pausedByHover;
    if (!shouldRun) {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      lastRef.current = null;
      return;
    }
    const step = (ts: number) => {
      if (lastRef.current == null) lastRef.current = ts;
      const dt = (ts - lastRef.current) / 1000;
      lastRef.current = ts;
      posRef.current -= 30 * dt;
      const setWidth = setRef.current?.offsetWidth ?? 0;
      if (setWidth > 0) {
        while (Math.abs(posRef.current) >= setWidth) posRef.current += setWidth;
      }
      track.style.transform = `translateX(${posRef.current}px)`;
      rafRef.current = window.requestAnimationFrame(step);
    };
    rafRef.current = window.requestAnimationFrame(step);
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      lastRef.current = null;
    };
  }, [pausedByHover, reducedMotion]);

  useEffect(() => {
    const root = viewportRef.current;
    if (!root) return;
    const obs = new IntersectionObserver(
      (entries) => {
        setVisibleKeys((prev) => {
          const next = { ...prev };
          for (const entry of entries) {
            const key = (entry.target as HTMLElement).dataset.key;
            if (!key) continue;
            next[key] = entry.isIntersecting && entry.intersectionRatio >= 0.35;
          }
          return next;
        });
      },
      { root, threshold: [0, 0.35, 0.6] },
    );
    const nodes = root.querySelectorAll<HTMLElement>("[data-key]");
    nodes.forEach((n) => obs.observe(n));
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    videoRefs.current.forEach((v, idx) => {
      if (!v) return;
      const key = idx < SAMPLE_VIDEOS.length ? `a-${idx}` : `b-${idx - SAMPLE_VIDEOS.length}`;
      const visible = Boolean(visibleKeys[key]);
      const manuallyPaused = Boolean(manualPauseRef.current[key]);
      const shouldPlay = visible && !manuallyPaused && !reducedMotion;
      if (shouldPlay) {
        const p = v.play();
        if (p && typeof p.catch === "function") p.catch(() => {});
      } else {
        v.pause();
      }
    });
  }, [visibleKeys, reducedMotion, videoStates]);

  const setState = (key: string, state: VideoState) => {
    setVideoStates((prev) => (prev[key] === state ? prev : { ...prev, [key]: state }));
  };

  const togglePlay = async (key: string, idx: number) => {
    const v = videoRefs.current[idx];
    if (!v) return;
    if (!v.paused) {
      manualPauseRef.current[key] = true;
      v.pause();
      setState(key, "paused");
      return;
    }
    manualPauseRef.current[key] = false;
    try {
      await v.play();
      setState(key, "playing");
    } catch {
      setState(key, "paused");
    }
  };

  const openSampleInEditor = (sampleId: string) => {
    const sample = SAMPLE_PROJECTS.find((s) => s.id === sampleId);
    if (!sample) return;
    const now = new Date().toISOString();
    writeActiveProject({
      projectId: `sample-${sample.id}`,
      projectType: "sample",
      name: sample.title,
      createdAt: now,
      updatedAt: now,
      sampleId: sample.id,
      fileName: `${sample.title}.mp4`,
      mediaKind: "video",
      durationSec: sample.durationSec,
    });
    router.push("/editor");
  };

  return (
    <section className={styles.carouselSection} aria-label="Sample reels" aria-labelledby="sample-reels-heading">
      <h2 id="sample-reels-heading" className={styles.sampleReelsHeading}>Sample Reels</h2>
      <div
        ref={viewportRef}
        className={styles.carouselViewport}
        onMouseEnter={() => setPausedByHover(true)}
        onMouseLeave={() => setPausedByHover(false)}
        onFocusCapture={() => setPausedByHover(true)}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPausedByHover(false);
        }}
      >
        <div className={styles.carouselTrack} ref={trackRef}>
          {[0, 1].map((copy) => (
            <div
              key={copy}
              className={styles.carouselSet}
              ref={copy === 0 ? setRef : undefined}
              aria-hidden={copy === 1 ? "true" : undefined}
            >
              {SAMPLE_VIDEOS.map((sample, i) => {
                const idx = copy * SAMPLE_VIDEOS.length + i;
                const key = `${copy === 0 ? "a" : "b"}-${i}`;
                const isPlaying = videoStates[key] === "playing";
                return (
                  <div className={styles.sampleSlide} key={key} data-key={key}>
                    <video
                      ref={(el) => { videoRefs.current[idx] = el; }}
                      className={styles.sampleSlideVideo}
                      src={sample.src}
                      poster={sample.poster}
                      muted
                      loop
                      playsInline
                      preload="metadata"
                      onPlay={() => setState(key, "playing")}
                      onPause={() => setState(key, "paused")}
                    />
                    <button
                      type="button"
                      className={styles.samplePlayBtn}
                      aria-label={`${isPlaying ? "Pause" : "Play"} ${sample.label} sample`}
                      aria-hidden={copy === 1 ? "true" : undefined}
                      tabIndex={copy === 1 ? -1 : 0}
                      onClick={() => togglePlay(key, idx)}
                    >
                      {isPlaying ? <Pause size={20} /> : <Play size={20} fill="currentColor" />}
                    </button>
                    <button
                      type="button"
                      className={styles.sampleOpenEditorBtn}
                      aria-label="Open this sample in the editor"
                      aria-hidden={copy === 1 ? "true" : undefined}
                      tabIndex={copy === 1 ? -1 : 0}
                      onClick={(e) => { e.stopPropagation(); openSampleInEditor(sample.id); }}
                    >
                      <ArrowUpRight size={18} aria-hidden="true" />
                      <span className={styles.sampleOpenEditorText}>Try in editor</span>
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
