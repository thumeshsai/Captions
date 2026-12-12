"use client";

import { useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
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
import styles from "./Dashboard.module.css";

const ACCEPT = "video/*,audio/*,.mp4,.mov,.m4v,.webm,.mkv,.mp3,.wav,.m4a,.aac,.ogg,.oga,.opus,.flac";
const HERO_VIDEO = "/samples/Native.mp4";

export function DashboardHome() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isProbing, setIsProbing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const openPicker = () => { if (!isProbing) inputRef.current?.click(); };

  const handleFile = async (file: File) => {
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
          <video className={styles.uploadCardVideo} src={HERO_VIDEO} autoPlay muted loop playsInline preload="metadata" />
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
          Up to 3 minutes · {formatBytes(MAX_FILE_SIZE_BYTES)} · audio is extracted on your device
        </p>
        {uploadError ? <p className={styles.uploadError} role="alert">{uploadError}</p> : null}
      </div>
    </div>
  );
}
