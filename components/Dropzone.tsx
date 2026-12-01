"use client";

import { useCallback, useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import { AlertCircle, ArrowUpRight, Loader2, RefreshCw, UploadCloud } from "lucide-react";
import { readMediaDuration } from "@/lib/media/readMediaDuration";
import {
  MAX_DURATION_SECONDS,
  formatDuration,
  getMediaKind,
  validateMediaFile,
} from "@/lib/media/validate";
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

const FORMAT_CHIPS = ["MP4", "MOV", "WEBM", "MP3", "WAV", "M4A"];

type DropzoneProps = {
  hasSelection: boolean;
  onSelect: (file: File, durationSec: number) => void;
};

export function Dropzone({ hasSelection, onSelect }: DropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const probeId = useRef(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isProbing, setIsProbing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openPicker = useCallback(() => {
    if (!isProbing) {
      inputRef.current?.click();
    }
  }, [isProbing]);

  const handleFile = useCallback(
    async (file: File) => {
      const basicError = validateMediaFile(file);

      if (basicError) {
        setError(basicError);
        return;
      }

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
          setError(
            `That clip is ${formatDuration(duration)} long. Trim it to 3 minutes or less, then try again.`,
          );
          return;
        }

        onSelect(file, duration);
      } catch (cause) {
        if (probeId.current !== requestId) return;

        setError(
          cause instanceof Error
            ? cause.message
            : "We couldn't read that file. Try another clip.",
        );
      } finally {
        if (probeId.current === requestId) {
          setIsProbing(false);
        }
      }
    },
    [onSelect],
  );

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current = 0;
    setIsDragging(false);

    if (isProbing) return;

    const file = event.dataTransfer.files?.[0];

    if (file) {
      void handleFile(file);
    }
  };

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current += 1;
    setIsDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);

    if (dragDepth.current === 0) {
      setIsDragging(false);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openPicker();
    }
  };

  return (
    <div className={styles.field}>
      <div
        role="button"
        tabIndex={0}
        aria-label={hasSelection ? "Replace the selected media file" : "Choose a video or audio file"}
        aria-busy={isProbing}
        className={[
          styles.zone,
          hasSelection ? styles.compact : "",
          isDragging ? styles.dragging : "",
          isProbing ? styles.busy : "",
        ]
          .filter(Boolean)
          .join(" ")}
        onClick={openPicker}
        onKeyDown={handleKeyDown}
        onDragEnter={handleDragEnter}
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = "copy";
        }}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <input
          ref={inputRef}
          className={styles.fileInput}
          type="file"
          accept={ACCEPT}
          tabIndex={-1}
          aria-hidden="true"
          onClick={(event) => event.stopPropagation()}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";

            if (file) {
              void handleFile(file);
            }
          }}
        />

        {hasSelection ? (
          <>
            <span className={styles.compactIcon}>
              {isProbing ? (
                <Loader2 className={styles.spin} size={16} aria-hidden="true" />
              ) : (
                <RefreshCw size={16} aria-hidden="true" />
              )}
            </span>
            <span className={styles.compactText}>
              <strong>{isProbing ? "Checking the new clip…" : "Replace this clip"}</strong>
              <span>
                {isProbing
                  ? "Reading duration on this device."
                  : "Drop another file, or click to browse"}
              </span>
            </span>
            {!isProbing && (
              <span className={styles.compactAction}>
                Browse <ArrowUpRight size={14} aria-hidden="true" />
              </span>
            )}
          </>
        ) : (
          <>
            <span className={styles.iconHalo}>
              {isProbing ? (
                <Loader2 className={styles.spin} size={23} aria-hidden="true" />
              ) : (
                <UploadCloud size={23} aria-hidden="true" />
              )}
            </span>

            <div className={styles.copy}>
              <h3>
                {isProbing
                  ? "Reading your clip…"
                  : isDragging
                    ? "Drop it — we've got it"
                    : "Drop your reel here"}
              </h3>
              <p>
                {isProbing
                  ? "Checking duration and media type locally."
                  : "or click anywhere in this box to browse"}
              </p>
            </div>

            {!isProbing && <span className={styles.browseChip}>Browse files</span>}

            <div className={styles.formatRow} aria-hidden="true">
              {FORMAT_CHIPS.map((format) => (
                <span key={format} className={styles.formatChip}>
                  {format}
                </span>
              ))}
            </div>

            <p className={styles.hint}>Up to 3 minutes · 200 MB · audio extracted on device</p>
          </>
        )}
      </div>

      {error && (
        <div className={styles.error} role="alert">
          <AlertCircle size={15} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
