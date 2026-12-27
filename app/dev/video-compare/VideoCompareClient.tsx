"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import styles from "./page.module.css";

type Item = { name: string; label: string; original: string; optimized: string; originalBytes: number; optimizedBytes: number };

const ITEMS: Item[] = [
  { name: "Demo.mp4", label: "Demo (editor sample)", original: "/samples/Demo.mp4", optimized: "/samples/optimized/Demo.mp4", originalBytes: 7405652, optimizedBytes: 7405652 },
  { name: "English.mp4", label: "English", original: "/samples/English.mp4", optimized: "/samples/optimized/English.mp4", originalBytes: 30387780, optimizedBytes: 5167138 },
  { name: "Mixed.mp4", label: "Mixed", original: "/samples/Mixed.mp4", optimized: "/samples/optimized/Mixed.mp4", originalBytes: 26288248, optimizedBytes: 7929568 },
  { name: "Native-CaptionStudio.mp4", label: "Native CaptionStudio", original: "/samples/Native-CaptionStudio.mp4", optimized: "/samples/optimized/Native-CaptionStudio.mp4", originalBytes: 10758414, optimizedBytes: 2261981 },
  { name: "Native.mp4", label: "Native (hero sample)", original: "/samples/Native.mp4", optimized: "/samples/optimized/Native.mp4", originalBytes: 12169672, optimizedBytes: 4258406 },
  { name: "Roman.mp4", label: "Roman", original: "/samples/Roman.mp4", optimized: "/samples/optimized/Roman.mp4", originalBytes: 40853208, optimizedBytes: 14228991 },
  { name: "Telugu.mp4", label: "Telugu", original: "/samples/Telugu.mp4", optimized: "/samples/optimized/Telugu.mp4", originalBytes: 10664843, optimizedBytes: 2794771 },
];

function mb(bytes: number) { return (bytes / 1048576).toFixed(2) + " MB"; }
function pct(orig: number, opt: number) { if (!orig) return "0%"; const p = ((opt - orig) / orig) * 100; return (p > 0 ? "+" : "") + p.toFixed(1) + "%"; }

export default function VideoComparePage() {
  const [index, setIndex] = useState(0);
  const item = ITEMS[index];
  const leftRef = useRef<HTMLVideoElement | null>(null);
  const rightRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRate] = useState(1);
  const [muted, setMuted] = useState(true);

  const syncTo = (t: number) => {
    const l = leftRef.current; const r = rightRef.current;
    if (l && Math.abs(l.currentTime - t) > 0.15) l.currentTime = t;
    if (r && Math.abs(r.currentTime - t) > 0.15) r.currentTime = t;
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset local playback UI when sample changes (dev-only page)
    setPlaying(false);
    setTime(0);
    setDuration(0);
    const l = leftRef.current; const r = rightRef.current;
    if (l) { l.pause(); l.currentTime = 0; l.load(); }
    if (r) { r.pause(); r.currentTime = 0; r.load(); }
  }, [index]);

  useEffect(() => {
    const l = leftRef.current; const r = rightRef.current;
    if (l) { l.playbackRate = rate; l.muted = muted; }
    if (r) { r.playbackRate = rate; r.muted = muted; }
  }, [rate, muted, index]);

  useEffect(() => {
    const l = leftRef.current;
    if (!l) return;
    const onTime = () => {
      setTime(l.currentTime);
      const r = rightRef.current;
      if (r && !r.paused && Math.abs(r.currentTime - l.currentTime) > 0.2) r.currentTime = l.currentTime;
      if (r && r.paused !== l.paused) { if (l.paused) r.pause(); else void r.play().catch(() => {}); }
    };
    const onMeta = () => setDuration(l.duration || 0);
    const onPlay = () => setPlaying(true);
    const onPause = () => { setPlaying(false); rightRef.current?.pause(); };
    const onEnded = () => { setPlaying(false); const r = rightRef.current; if (r) { r.pause(); } };
    l.addEventListener("timeupdate", onTime);
    l.addEventListener("loadedmetadata", onMeta);
    l.addEventListener("durationchange", onMeta);
    l.addEventListener("play", onPlay);
    l.addEventListener("pause", onPause);
    l.addEventListener("ended", onEnded);
    return () => {
      l.removeEventListener("timeupdate", onTime);
      l.removeEventListener("loadedmetadata", onMeta);
      l.removeEventListener("durationchange", onMeta);
      l.removeEventListener("play", onPlay);
      l.removeEventListener("pause", onPause);
      l.removeEventListener("ended", onEnded);
    };
  }, [index]);

  const togglePlay = async () => {
    const l = leftRef.current; const r = rightRef.current;
    if (!l || !r) return;
    if (l.paused) {
      syncTo(l.currentTime);
      try { await Promise.all([l.play(), r.play()]); } catch { /* ignore */ }
    } else {
      l.pause(); r.pause();
    }
  };

  const seek = (t: number) => {
    const l = leftRef.current; const r = rightRef.current;
    if (l) l.currentTime = t;
    if (r) r.currentTime = t;
    setTime(t);
  };

  const jump = (delta: number) => {
    const next = Math.min(Math.max(0, (leftRef.current?.currentTime || 0) + delta), duration || 9999);
    seek(next);
  };

  const fmt = (s: number) => {
    if (!Number.isFinite(s)) return "0:00";
    const m = Math.floor(s / 60); const sec = Math.floor(s % 60);
    return `${m}:${String(sec).padStart(2, "0")}`;
  };

  const savings = useMemo(() => item.originalBytes - item.optimizedBytes, [item]);

  return (
    <main className={styles.page}>
      <div className={styles.header}>
        <p className={styles.kicker}>Temporary QA page</p>
        <h1 className={styles.title}>Video quality comparison</h1>
        <p className={styles.sub}>Original (left) vs optimized candidate (right). Playback is synchronized. Originals are not replaced.</p>
      </div>

      <div className={styles.controlsRow}>
        <label className={styles.label}>
          Sample
          <select className={styles.select} value={index} onChange={(e) => setIndex(Number(e.target.value))}>
            {ITEMS.map((it, i) => <option key={it.name} value={i}>{it.label}</option>)}
          </select>
        </label>
        <div className={styles.meta}>
          <span><strong>Original:</strong> {mb(item.originalBytes)}</span>
          <span><strong>Optimized:</strong> {mb(item.optimizedBytes)}</span>
          <span className={savings >= 0 ? styles.good : styles.bad}><strong>Delta:</strong> {pct(item.originalBytes, item.optimizedBytes)} ({(savings/1048576).toFixed(2)} MB)</span>
        </div>
      </div>

      <div className={styles.grid}>
        <section className={styles.panel}>
          <div className={styles.panelHead}><span className={styles.badge}>Original</span><span className={styles.path}>{item.original}</span></div>
          <div className={styles.videoFrame}>
            <video ref={leftRef} className={styles.video} src={item.original} playsInline muted={muted} preload="metadata" />
          </div>
        </section>
        <section className={styles.panel}>
          <div className={styles.panelHead}><span className={`${styles.badge} ${styles.badgeOpt}`}>Optimized</span><span className={styles.path}>{item.optimized}</span></div>
          <div className={styles.videoFrame}>
            <video ref={rightRef} className={styles.video} src={item.optimized} playsInline muted={muted} preload="metadata" />
          </div>
        </section>
      </div>

      <div className={styles.transport}>
        <div className={styles.buttons}>
          <button type="button" className={styles.btn} onClick={() => jump(-2)}>-2s</button>
          <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={() => void togglePlay()}>{playing ? "Pause" : "Play both"}</button>
          <button type="button" className={styles.btn} onClick={() => jump(2)}>+2s</button>
          <button type="button" className={styles.btn} onClick={() => seek(0)}>Restart</button>
        </div>
        <label className={styles.scrubLabel}>
          <span>{fmt(time)} / {fmt(duration)}</span>
          <input className={styles.scrub} type="range" min={0} max={duration || 0} step={0.01} value={Math.min(time, duration || 0)} onChange={(e) => seek(Number(e.target.value))} />
        </label>
        <label className={styles.smallLabel}>Speed
          <select className={styles.selectSmall} value={rate} onChange={(e) => setRate(Number(e.target.value))}>
            {[0.5, 0.75, 1, 1.25, 1.5].map((r) => <option key={r} value={r}>{r}x</option>)}
          </select>
        </label>
        <label className={styles.check}><input type="checkbox" checked={muted} onChange={(e) => setMuted(e.target.checked)} /> Muted</label>
      </div>

      <p className={styles.note}>Check caption/text sharpness, edges, gradients, motion, faces, and audio (unmute to compare). Use frame-step by pausing and scrubbing. This page is temporary and does not affect production.</p>
    </main>
  );
}
