"use client";

import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { Upload } from "lucide-react";
import { saveMediaSelection } from "@/lib/media/storage";
import { readMediaDuration } from "@/lib/media/readMediaDuration";
import {
  MAX_DURATION_SECONDS,
  MAX_FILE_SIZE_BYTES,
  formatBytes,
  formatDuration,
  getMediaKind,
  validateMediaFile,
} from "@/lib/media/validate";
import { makeProjectId, touchProject, upsertProject, writeActiveProject } from "@/lib/projects/storage";
import { captureVideoFrame } from "@/lib/media/captureVideoFrame";
import { AuthPromptModal } from "@/components/AuthPromptModal";
import styles from "./Dashboard.module.css";

const ACCEPT = "video/*,audio/*,.mp4,.mov,.m4v,.webm,.mkv,.mp3,.wav,.m4a,.aac,.ogg,.oga,.opus,.flac";
const HERO_VIDEO = "/samples/Native.mp4";
const HERO_POSTER = "/samples/optimized/Native-poster.jpg";

export function DashboardHome() {
  const router = useRouter();
  const { isSignedIn } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const cardRef = useRef<HTMLElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProbing, setIsProbing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  const [heroSrc, setHeroSrc] = useState<string | undefined>(undefined);
  const [shouldPlayHero, setShouldPlayHero] = useState(false);

  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) return;

    // Poster-first: do not auto-download the hero video. Load only on intent.
    const load = () => {
      setHeroSrc((prev) => prev ?? HERO_VIDEO);
      setShouldPlayHero(true);
    };

    card.addEventListener("pointerenter", load, { once: true });
    card.addEventListener("focusin", load);
    return () => {
      card.removeEventListener("pointerenter", load);
      card.removeEventListener("focusin", load);
    };
  }, []);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !heroSrc || !shouldPlayHero) return;
    const p = v.play();
    if (p && typeof p.catch === "function") p.catch(() => {});
  }, [heroSrc, shouldPlayHero]);

  const requireAuth = () => {
    if (isSignedIn) return true;
    setShowAuthPrompt(true);
    return false;
  };

  const ensureHeroLoaded = () => {
    if (!heroSrc) {
      setHeroSrc(HERO_VIDEO);
      setShouldPlayHero(true);
    }
  };

  const openPicker = () => {
    if (isProbing) return;
    if (!requireAuth()) return;
    ensureHeroLoaded();
    inputRef.current?.click();
  };

  const handleFile = async (file: File) => {
    if (!isSignedIn) { setShowAuthPrompt(true); return; }
    const basicError = validateMediaFile(file);
    if (basicError) { setUploadError(basicError); return; }
    const kind = getMediaKind(file);
    if (!kind) { setUploadError("That file type isn't supported. Try MP4, MOV, WebM, MP3, WAV or M4A."); return; }

    setUploadError(null);
    setIsProbing(true);
    try {
      const duration = await readMediaDuration(file, kind);
      if (duration > MAX_DURATION_SECONDS) {
        setUploadError(`That clip is ${formatDuration(duration)} long. Trim it to 3 minutes or less, then try again.`);
        return;
      }

      const now = new Date().toISOString();
      const project = {
        projectId: makeProjectId(),
        projectType: "upload" as const,
        name: file.name.replace(/\.[^.]+$/, "") || "Untitled project",
        createdAt: now,
        updatedAt: now,
        fileName: file.name,
        mediaKind: kind,
        durationSec: duration,
      };

      await saveMediaSelection({ name: file.name, type: file.type, blob: file, durationSec: duration, kind }, project.projectId);
      let thumbnailDataUrl: string | undefined;
      if (kind === "video") {
        const url = URL.createObjectURL(file);
        try {
          thumbnailDataUrl = await captureVideoFrame(url, 1);
        } catch {
          // ignore thumbnail failure
        } finally {
          URL.revokeObjectURL(url);
        }
      }
      const projectWithThumb = thumbnailDataUrl ? { ...project, thumbnailDataUrl } : project;
      writeActiveProject(projectWithThumb);
      touchProject(projectWithThumb);
      if (thumbnailDataUrl) upsertProject({ ...projectWithThumb, projectType: "upload", status: "draft" as const, lastEditedAt: now, lastOpenedAt: now });
      router.push("/editor");
    } catch (cause) {
      setUploadError(cause instanceof Error ? cause.message : "We couldn't read that file. Try another clip.");
    } finally {
      setIsProbing(false);
    }
  };

  const onDragEnter = (e: DragEvent<HTMLElement>) => { e.preventDefault(); dragDepth.current += 1; setIsDragging(true); };
  const onDragLeave = (e: DragEvent<HTMLElement>) => { e.preventDefault(); dragDepth.current = Math.max(0, dragDepth.current - 1); if (dragDepth.current === 0) setIsDragging(false); };
  const onDragOver = (e: DragEvent<HTMLElement>) => { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; };
  const onDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    dragDepth.current = 0;
    setIsDragging(false);
    if (isProbing) return;
    if (!requireAuth()) return;
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openPicker(); }
  };

  return (
    <div className={styles.heroPage}>
      <div className={styles.heroCenter}>
        <p className={styles.heroLabel}>SHORT REELS</p>
        <h1 className={styles.heroHeading}>Drop a reel, get captions</h1>

        <div
          ref={(el) => { cardRef.current = el; }}
          className={`${styles.uploadCard} ${isDragging ? styles.uploadCardDragging : ""}`}
          role="button"
          tabIndex={0}
          aria-label="Upload a video or audio file"
          aria-busy={isProbing}
          onClick={openPicker}
          onKeyDown={onKeyDown}
          onDragEnter={onDragEnter}
          onDragLeave={onDragLeave}
          onDragOver={onDragOver}
          onDrop={onDrop}
          onPointerEnter={ensureHeroLoaded}
        >
          <input
            ref={inputRef}
            className={styles.heroFileInput}
            type="file"
            accept={ACCEPT}
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void handleFile(file);
            }}
          />
          {!heroSrc ? (
            <img
              src={HERO_POSTER}
              alt=""
              className={styles.uploadCardVideo}
              fetchPriority="high"
              decoding="async"
              aria-hidden="true"
            />
          ) : null}
          <video
            ref={videoRef}
            className={styles.uploadCardVideo}
            src={heroSrc}
            poster={HERO_POSTER}
            autoPlay={Boolean(heroSrc)}
            muted
            loop
            playsInline
            preload="none"
            aria-hidden="true"
            tabIndex={-1}
          />
          <div className={styles.uploadCardOverlay} aria-hidden="true" />
          <div className={styles.uploadCardBottom}>
            <button
              type="button"
              className={styles.dropFilesBtn}
              onClick={(e) => { e.stopPropagation(); openPicker(); }}
              disabled={isProbing}
            >
              <Upload size={16} aria-hidden="true" />
              {isProbing ? "Checking..." : "Drop Files"}
            </button>
          </div>
        </div>

        <p className={styles.heroMeta}>
          Up to 3 minutes A· {formatBytes(MAX_FILE_SIZE_BYTES)} A· audio is extracted on your device
        </p>
        {uploadError ? <p className={styles.uploadError} role="alert">{uploadError}</p> : null}
      </div>
      <AuthPromptModal
        open={showAuthPrompt}
        onClose={() => setShowAuthPrompt(false)}
        title="Sign in to upload"
        message="Create a free account to upload your reel, generate captions, and save your project."
        redirectUrl="/dashboard#dashboard-home"
      />
    </div>
  );
}
