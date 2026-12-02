"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { AudioLines, FileVideo2, Music2, Pause, Play, Trash2, Volume2, VolumeX } from "lucide-react";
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
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [duration, setDuration] = useState(selection.durationSec || 0);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const syncTime = () => setTimeSec(element.currentTime);
    const syncPlay = () => setPlaying(!element.paused);
    const syncDuration = () => setDuration(element.duration || selection.durationSec || 0);
    const syncMute = () => setMuted(element.muted);

    element.addEventListener("timeupdate", syncTime);
    element.addEventListener("seeked", syncTime);
    element.addEventListener("play", syncPlay);
    element.addEventListener("pause", syncPlay);
    element.addEventListener("loadedmetadata", syncDuration);
    element.addEventListener("durationchange", syncDuration);
    element.addEventListener("volumechange", syncMute);

    let frameHandle: number | null = null;
    let rafHandle: number | null = null;
    let cancelled = false;
    const video = element as VideoFrameElement;
    const hasFrameCallback = typeof video.requestVideoFrameCallback === "function";

    const subscribeFrames = () => {
      if (cancelled || !hasFrameCallback) return;
      frameHandle = video.requestVideoFrameCallback!((_now, metadata) => {
        setTimeSec(typeof metadata?.mediaTime === "number" ? metadata.mediaTime : element.currentTime);
        subscribeFrames();
      });
    };
    subscribeFrames();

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
    syncPlay();
    syncDuration();
    syncMute();

    return () => {
      cancelled = true;
      element.removeEventListener("timeupdate", syncTime);
      element.removeEventListener("seeked", syncTime);
      element.removeEventListener("play", syncPlay);
      element.removeEventListener("pause", syncPlay);
      element.removeEventListener("loadedmetadata", syncDuration);
      element.removeEventListener("durationchange", syncDuration);
      element.removeEventListener("volumechange", syncMute);
      element.removeEventListener("play", startPolling);
      element.removeEventListener("playing", startPolling);
      if (frameHandle !== null && typeof video.cancelVideoFrameCallback === "function") {
        video.cancelVideoFrameCallback(frameHandle);
      }
      if (rafHandle !== null) cancelAnimationFrame(rafHandle);
    };
  }, [ref, selection.url, isVideo, selection.durationSec]);

  const togglePlay = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    if (el.paused) void el.play();
    else el.pause();
  }, [ref]);

  const toggleMute = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.muted = !el.muted;
  }, [ref]);

  const onSeekBar = useCallback((value: number) => {
    const el = ref.current;
    if (!el) return;
    el.currentTime = value;
    setTimeSec(value);
  }, [ref]);

  const pct = duration > 0 ? Math.min(100, (timeSec / duration) * 100) : 0;

  return (
    <figure className={styles.preview}>
      <div className={styles.stage}>
        {isVideo ? (
          <>
            <video
              ref={ref as RefObject<HTMLVideoElement>}
              className={styles.video}
              src={selection.url}
              playsInline
              preload="metadata"
              onClick={togglePlay}
            />
            {!playing ? (
              <button type="button" className={styles.centerPlay} onClick={togglePlay} aria-label="Play">
                <Play size={28} fill="currentColor" />
              </button>
            ) : null}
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

      {isVideo ? (
        <div className={styles.controls}>
          <button type="button" className={styles.controlBtn} onClick={togglePlay} aria-label={playing ? "Pause" : "Play"}>
            {playing ? <Pause size={16} /> : <Play size={16} fill="currentColor" />}
          </button>
          <span className={styles.timecode}>{formatDuration(timeSec)}</span>
          <input
            className={styles.seek}
            type="range"
            min={0}
            max={duration || 0}
            step={0.01}
            value={Math.min(timeSec, duration || 0)}
            onChange={(e) => onSeekBar(Number(e.target.value))}
            aria-label="Seek video"
            style={{ background: `linear-gradient(90deg, var(--primary) ${pct}%, rgba(255,255,255,0.12) ${pct}%)` }}
          />
          <span className={styles.timecode}>{formatDuration(duration)}</span>
          <button type="button" className={styles.controlBtn} onClick={toggleMute} aria-label={muted ? "Unmute" : "Mute"}>
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
        </div>
      ) : null}

      <figcaption className={styles.metaBar}>
        <span className={styles.kindIcon} aria-hidden="true">
          {isVideo ? <FileVideo2 size={14} /> : <Music2 size={14} />}
        </span>
        <span className={styles.fileName} title={selection.file.name}>
          {selection.file.name}
        </span>
        <span className={styles.fileMeta}>
          {formatDuration(duration || selection.durationSec)} · {formatBytes(selection.file.size)}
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
