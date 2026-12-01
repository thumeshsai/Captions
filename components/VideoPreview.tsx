"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { AudioLines, FileVideo2, Music2, Trash2 } from "lucide-react";
import { CaptionOverlay } from "./CaptionOverlay";
import type { MediaSelection } from "@/lib/media/types";
import { formatBytes, formatDuration } from "@/lib/media/validate";
import type { Cue } from "@/lib/subtitles/types";
import type { CaptionSettings } from "@/lib/timeline/types";
import styles from "./VideoPreview.module.css";

type VideoPreviewProps = {
  selection: MediaSelection;
  onRemove: () => void;
  cues: Cue[];
  captionSettings: CaptionSettings;
  mediaRef?: RefObject<HTMLMediaElement | null>;
};

type VideoFrameElement = HTMLVideoElement & {
  requestVideoFrameCallback?: (callback: (now: number, metadata: unknown) => void) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

export function VideoPreview({
  selection,
  onRemove,
  cues,
  captionSettings,
  mediaRef,
}: VideoPreviewProps) {
  const isVideo = selection.kind === "video";
  const localRef = useRef<HTMLMediaElement | null>(null);
  const ref = mediaRef ?? localRef;
  const [timeSec, setTimeSec] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const syncTime = () => {
      setTimeSec(element.currentTime);
    };
    element.addEventListener("timeupdate", syncTime);
    element.addEventListener("seeked", syncTime);

    let frameHandle: number | null = null;
    let cancelled = false;
    const video = element as VideoFrameElement;

    const subscribeFrames = () => {
      if (cancelled || typeof video.requestVideoFrameCallback !== "function") return;
      frameHandle = video.requestVideoFrameCallback(() => {
        syncTime();
        subscribeFrames();
      });
    };
    subscribeFrames();

    return () => {
      cancelled = true;
      element.removeEventListener("timeupdate", syncTime);
      element.removeEventListener("seeked", syncTime);
      if (frameHandle !== null && typeof video.cancelVideoFrameCallback === "function") {
        video.cancelVideoFrameCallback(frameHandle);
      }
    };
  }, [ref, selection.url, isVideo]);

  return (
    <figure className={styles.preview}>
      <div className={styles.stage}>
        {isVideo ? (
          <>
            <video
              ref={ref as RefObject<HTMLVideoElement>}
              className={styles.video}
              src={selection.url}
              controls
              playsInline
              preload="metadata"
            />
          </>
        ) : (
          <div className={styles.audioStage}>
            <span className={styles.audioHalo} aria-hidden="true">
              <AudioLines size={32} />
            </span>
            <span className={styles.audioTitle} title={selection.file.name}>
              {selection.file.name}
            </span>
            <audio
              ref={ref as RefObject<HTMLAudioElement>}
              className={styles.audio}
              src={selection.url}
              controls
              preload="metadata"
            />
          </div>
        )}
        <CaptionOverlay
          cues={cues}
          timeSec={timeSec}
          settings={captionSettings}
          onSeek={(seekTime) => {
            const element = ref.current;
            if (!element) return;
            element.currentTime = seekTime;
          }}
        />
      </div>

      <figcaption className={styles.metaBar}>
        <span className={styles.kindIcon} aria-hidden="true">
          {isVideo ? <FileVideo2 size={14} /> : <Music2 size={14} />}
        </span>
        <span className={styles.fileName} title={selection.file.name}>
          {selection.file.name}
        </span>
        <span className={styles.fileMeta}>
          {formatDuration(selection.durationSec)} · {formatBytes(selection.file.size)}
        </span>
        <button
          type="button"
          className={styles.removeButton}
          onClick={onRemove}
          aria-label="Remove media"
          title="Remove media"
        >
          <Trash2 size={14} aria-hidden="true" />
        </button>
      </figcaption>
    </figure>
  );
}
