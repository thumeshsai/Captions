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
  requestVideoFrameCallback?: (
    callback: (now: number, metadata: { mediaTime?: number }) => void,
  ) => number;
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
    let rafHandle: number | null = null;
    let cancelled = false;
    const video = element as VideoFrameElement;
    const hasFrameCallback = typeof video.requestVideoFrameCallback === "function";

    // Video: mediaTime is the timestamp of the frame actually on screen, which
    // is more exact than currentTime (it can be a frame ahead of what you see).
    const subscribeFrames = () => {
      if (cancelled || !hasFrameCallback) return;
      frameHandle = video.requestVideoFrameCallback!((_now, metadata) => {
        setTimeSec(typeof metadata?.mediaTime === "number" ? metadata.mediaTime : element.currentTime);
        subscribeFrames();
      });
    };
    subscribeFrames();

    // Audio (and video without frame callbacks): timeupdate only fires about
    // 4 times a second, so poll every animation frame while playing.
    const tick = () => {
      if (cancelled) return;
      setTimeSec(element.currentTime);
      rafHandle = element.paused || element.ended ? null : requestAnimationFrame(tick);
    };
    const startPolling = () => {
      if (hasFrameCallback || rafHandle !== null) return;
      rafHandle = requestAnimationFrame(tick);
    };
    element.addEventListener("play", startPolling);
    element.addEventListener("playing", startPolling);
    if (!element.paused) startPolling();

    return () => {
      cancelled = true;
      element.removeEventListener("timeupdate", syncTime);
      element.removeEventListener("seeked", syncTime);
      element.removeEventListener("play", startPolling);
      element.removeEventListener("playing", startPolling);
      if (frameHandle !== null && typeof video.cancelVideoFrameCallback === "function") {
        video.cancelVideoFrameCallback(frameHandle);
      }
      if (rafHandle !== null) cancelAnimationFrame(rafHandle);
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