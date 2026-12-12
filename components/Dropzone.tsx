"use client";

import { useCallback, useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from "react";

const HERO_REELS = ["/samples/Native.mp4", "/samples/Roman.mp4", "/samples/Mixed.mp4", "/samples/English.mp4"];
import { AlertCircle, ArrowUpRight, Loader2, Lock, RefreshCw, Upload } from "lucide-react";
import { readMediaDuration } from "@/lib/media/readMediaDuration";
import {
  ACCEPTED_FORMAT_LABELS,
  MAX_DURATION_SECONDS,
  MAX_FILE_SIZE_BYTES,
  formatBytes,
  formatDuration,
  getMediaKind,
  validateMediaFile,
} from "@/lib/media/validate";
import { HalftoneOrb } from "./HalftoneOrb";
import styles from "./Dropzone.module.css";

const ACCEPT = [
  "video/*",
  "audio/*",
  ".mp4",
  ".mov",
  ".m4v",
  ".webm",
  ".mkv",
  ".mp3",
  ".wav",
  ".m4a",
  ".aac",
  ".ogg",
  ".oga",
  ".opus",
  ".flac",
].join(",");

type DropzoneProps = {
  hasSelection: boolean;
  onSelect: (file: File, durationSec: number) => void;
  variant?: "card" | "hero";
};

export function Dropzone({ hasSelection, onSelect, variant = "card" }: DropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const probeId = useRef(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isProbing, setIsProbing] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isCoarsePointer, setIsCoarsePointer] = useState(false);
  const [heroReelIndex, setHeroReelIndex] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) return;
    const timer = window.setInterval(() => {
      setHeroReelIndex((i) => (i + 1) % HERO_REELS.length);
    }, 10000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(pointer: coarse), (max-width: 820px)");
    const update = () => setIsCoarsePointer(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);

  const openPicker = useCallback(() => {
    if (!isProbing) inputRef.current?.click();
  }, [isProbing]);

  const handleFile = useCallback(
    async (file: File) => {
      const basicError = validateMediaFile(file);
      if (basicError) { setError(basicError); return; }

      const kind = getMediaKind(file);
      if (!kind) {
        setError("That file type isn't supported. Try MP4, MOV, WebM, MP3, WAV or M4A.");
        return;
      }

      const requestId = probeId.current + 1;
      probeId.current = requestId;
      setError(null);
      setIsProbing(true);

      try {
        const duration = await readMediaDuration(file, kind);
        if (probeId.current !== requestId) return;
        if (duration > MAX_DURATION_SECONDS) {
          setError(`That clip is ${formatDuration(duration)} long. Trim it to 3 minutes or less, then try again.`);
          return;
        }
        onSelect(file, duration);
      } catch (cause) {
        if (probeId.current !== requestId) return;
        setError(cause instanceof Error ? cause.message : "We couldn't read that file. Try another clip.");
      } finally {
        if (probeId.current === requestId) setIsProbing(false);
      }
    },
    [onSelect],
  );

  const handleDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    dragDepth.current = 0;
    setIsDragging(false);
    if (isProbing) return;
    const file = event.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  const handleDragEnter = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    dragDepth.current += 1;
    setIsDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setIsDragging(false);
  };

  const handleDragOver = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openPicker();
    }
  };

  const maxMinutes = Math.round(MAX_DURATION_SECONDS / 60);
  const limitLabel = `Up to ${maxMinutes} minutes · ${formatBytes(MAX_FILE_SIZE_BYTES)} · audio is extracted on your device`;
  const shortLimitLabel = `Up to ${maxMinutes} min · ${formatBytes(MAX_FILE_SIZE_BYTES)} · stays on your device`;
  const boosted = isDragging || isHovered;

  if (variant === "hero") {
    return (
      <section
        className={`${styles.heroBanner} ${isDragging ? styles.heroBannerDragging : ""}`}
        aria-label="Upload a reel"
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <input
          ref={inputRef}
          className={styles.heroFileInput}
          type="file"
          accept={ACCEPT}
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void handleFile(file);
          }}
        />
        <div className={styles.heroGlow} aria-hidden="true" />
        <div className={styles.heroLeft}>
          <p className={styles.heroEyebrow}>SHORT REELS</p>
          <h1 className={styles.heroTitle}>Drop a reel,<br />get captions</h1>
          <p className={styles.heroSub}>Upload your video and generate accurate captions in Telugu, Hindi, English and more.</p>

          <div className={styles.heroActions}>
            <button type="button" className={styles.heroBrowseBtn} onClick={openPicker} disabled={isProbing} aria-busy={isProbing}>
              {isProbing ? <Loader2 className={styles.spin} size={16} aria-hidden="true" /> : <Upload size={16} aria-hidden="true" />}
              {isProbing ? "Checking clip…" : "Browse files"}
            </button>
            <button type="button" className={styles.heroGhostBtn} onClick={openPicker} disabled={isProbing}>
              {isDragging ? "Release to upload" : "or drop a file anywhere"}
            </button>
          </div>

          <div className={styles.heroFormats} aria-label="Accepted formats">
            {ACCEPTED_FORMAT_LABELS.map((format) => (
              <span key={format} className={styles.heroFormatChip}>{format}</span>
            ))}
          </div>

          {error ? (
            <p className={styles.heroError} role="alert"><AlertCircle size={15} aria-hidden="true" /><span>{error}</span></p>
          ) : (
            <p className={styles.heroNote}>
              <Lock size={13} className={styles.heroNoteIcon} aria-hidden="true" />
              <span className={styles.footerNoteFull}>{limitLabel}</span>
              <span className={styles.footerNoteShort}>{shortLimitLabel}</span>
            </p>
          )}
          {isDragging ? <p className={styles.heroDropHint} aria-live="polite">Release to upload</p> : null}
        </div>

        <div className={styles.heroRight} aria-hidden="true">
          <div className={styles.miniReel}>
            <video
              key={HERO_REELS[heroReelIndex]}
              className={styles.miniReelVideo}
              src={HERO_REELS[heroReelIndex]}
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
            />
          </div>
        </div>
      </section>
    );
  }

  if (hasSelection) {
    return (
      <div className={styles.field}>
        <div
          role="button"
          tabIndex={0}
          aria-label="Replace the selected media file"
          aria-busy={isProbing}
          className={[styles.zone, styles.compact, isDragging ? styles.dragging : "", isProbing ? styles.busy : ""].filter(Boolean).join(" ")}
          onClick={openPicker}
          onKeyDown={handleKeyDown}
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
        >
          <input ref={inputRef} className={styles.fileInput} type="file" accept={ACCEPT} tabIndex={-1} aria-hidden="true" onClick={(event) => event.stopPropagation()} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void handleFile(file); }} />
          <span className={styles.compactIcon}>{isProbing ? <Loader2 className={styles.spin} size={16} aria-hidden="true" /> : <RefreshCw size={16} aria-hidden="true" />}</span>
          <span className={styles.compactText}>
            <strong>{isProbing ? "Checking the new clip…" : "Replace this clip"}</strong>
            <span>{isProbing ? "Reading duration on this device." : "Drop another file, or click to browse"}</span>
          </span>
          {!isProbing && <span className={styles.compactAction}>Browse <ArrowUpRight size={14} aria-hidden="true" /></span>}
        </div>
        {error && <div className={styles.error} role="alert"><AlertCircle size={15} aria-hidden="true" /><span>{error}</span></div>}
      </div>
    );
  }

  return (
    <div className={styles.card}>
      <p className={styles.eyebrow}>STEP 1</p>
      <h2 className={styles.heading}>Drop a reel, get captions</h2>
      <p className={styles.subtext}>Upload your video and generate accurate captions in Telugu, Hindi, English and more.</p>

      <div
        role="button"
        tabIndex={0}
        aria-label="Upload a video or audio file"
        aria-busy={isProbing}
        className={[styles.zone, isDragging ? styles.dragging : "", isProbing ? styles.busy : "", boosted ? styles.active : ""].filter(Boolean).join(" ")}
        onClick={openPicker}
        onKeyDown={handleKeyDown}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onFocus={() => setIsHovered(true)}
        onBlur={() => setIsHovered(false)}
      >
        <input ref={inputRef} className={styles.fileInput} type="file" accept={ACCEPT} tabIndex={-1} aria-hidden="true" onClick={(event) => event.stopPropagation()} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void handleFile(file); }} />
        <HalftoneOrb className={styles.orb} boost={boosted ? 1.25 : 1} />
        <div className={styles.copy}>
          <h3 className={styles.zoneTitle}>{isProbing ? "Reading your clip..." : isDragging ? "Release to upload" : isCoarsePointer ? "Tap to choose a reel" : "Drop your reel here"}</h3>
          {!error ? <p className={styles.zoneHint}>{isProbing ? "Checking duration and media type locally." : "or click anywhere in this box to browse"}</p> : null}
        </div>
        <button type="button" className={styles.browseButton} disabled={isProbing} tabIndex={-1} onClick={(event) => { event.stopPropagation(); openPicker(); }}>
          {isProbing ? <><Loader2 className={styles.spin} size={15} aria-hidden="true" /> Checking…</> : "Browse files"}
        </button>
        <div className={styles.formatRow} aria-label="Accepted formats">
          {ACCEPTED_FORMAT_LABELS.map((format) => (
            <span key={format} className={styles.formatChip}>{format}</span>
          ))}
        </div>
      </div>

      {error ? (
        <div className={styles.error} role="alert"><AlertCircle size={15} aria-hidden="true" /><span>{error}</span></div>
      ) : (
        <p className={styles.footerNote}>
          <Lock size={13} className={styles.lockIcon} aria-hidden="true" />
          <span className={styles.footerNoteFull}>{limitLabel}</span>
          <span className={styles.footerNoteShort}>{shortLimitLabel}</span>
        </p>
      )}
    </div>
  );
}
