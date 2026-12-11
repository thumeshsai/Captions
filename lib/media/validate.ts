export const MAX_DURATION_SECONDS = 180;
export const MAX_FILE_SIZE_BYTES = 200 * 1024 * 1024;

/** Display labels for the upload UI (derived from supported upload types). */
export const ACCEPTED_FORMAT_LABELS = ["MP4", "MOV", "WEBM", "MP3", "WAV", "M4A"] as const;

export type MediaKind = "video" | "audio";

type FileLike = {
  name: string;
  type: string;
  size: number;
};

const VIDEO_EXTENSIONS = new Set(["mp4", "mov", "m4v", "webm", "mkv", "avi"]);
const AUDIO_EXTENSIONS = new Set([
  "mp3",
  "wav",
  "m4a",
  "aac",
  "ogg",
  "oga",
  "opus",
  "flac",
  "aiff",
  "aif",
  "wma",
  "amr",
]);

function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot + 1).toLowerCase();
}

/**
 * Resolve whether a file should be treated as video or audio.
 * Extension fallback matters on Windows, where some browsers report an
 * empty or generic MIME type for .mov and .m4a files.
 */
export function getMediaKind(file: Pick<FileLike, "name" | "type">): MediaKind | null {
  const mime = file.type.toLowerCase();

  if (mime.startsWith("video/")) {
    return "video";
  }

  if (mime.startsWith("audio/")) {
    return "audio";
  }

  const extension = extensionOf(file.name);

  if (VIDEO_EXTENSIONS.has(extension)) {
    return "video";
  }

  if (AUDIO_EXTENSIONS.has(extension)) {
    return "audio";
  }

  return null;
}

/** Returns a friendly validation error, or null when the file passes the basics. */
export function validateMediaFile(file: FileLike): string | null {
  if (file.size <= 0) {
    return "That file is empty. Pick a clip with some audio in it.";
  }

  if (!getMediaKind(file)) {
    return "That file type isn't supported. Try MP4, MOV, WebM, MP3, WAV or M4A.";
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return `That file is ${formatBytes(file.size)} — the limit is ${formatBytes(MAX_FILE_SIZE_BYTES)}.`;
  }

  return null;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 B";
  }

  const units = ["B", "KB", "MB", "GB"];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** exponent;
  const digits = value >= 100 || exponent === 0 ? 0 : 1;

  return `${value.toFixed(digits)} ${units[exponent]}`;
}

export function formatDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return "0:00";
  }

  const rounded = Math.round(totalSeconds);
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const seconds = rounded % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
