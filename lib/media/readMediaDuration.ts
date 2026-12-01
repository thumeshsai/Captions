import type { MediaKind } from "./validate";

const METADATA_TIMEOUT_MS = 15_000;

/**
 * Read a local file's duration without uploading anything.
 * Creates a throwaway media element, then releases the object URL immediately.
 */
export function readMediaDuration(
  file: File,
  kind: MediaKind,
  timeoutMs = METADATA_TIMEOUT_MS,
): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const element = document.createElement(kind === "audio" ? "audio" : "video");
    let settled = false;

    const cleanup = () => {
      window.clearTimeout(timer);
      element.onloadedmetadata = null;
      element.onerror = null;
      element.removeAttribute("src");
      element.load();
      URL.revokeObjectURL(url);
    };

    const succeed = (duration: number) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(duration);
    };

    const fail = (message: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(message));
    };

    const timer = window.setTimeout(() => {
      fail("We couldn't read this file's duration. Try a shorter MP4, MOV or audio file.");
    }, timeoutMs);

    element.preload = "metadata";
    element.onloadedmetadata = () => {
      const duration = element.duration;

      if (!Number.isFinite(duration) || duration <= 0) {
        fail("This file has no readable audio track. Try another clip.");
        return;
      }

      succeed(duration);
    };
    element.onerror = () => {
      fail("Your browser couldn't decode this file. Try MP4 (H.264) or MP3.");
    };
    element.src = url;
  });
}
