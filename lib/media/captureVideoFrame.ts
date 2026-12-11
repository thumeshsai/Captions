export async function captureVideoFrame(url: string, seekToSec = 0.2): Promise<string> {
  if (typeof document === "undefined") throw new Error("No document");

  return await new Promise<string>((resolve, reject) => {
    const video = document.createElement("video");
    let settled = false;
    const cleanup = () => {
      video.pause();
      video.removeAttribute("src");
      video.load();
      video.onloadedmetadata = null;
      video.onseeked = null;
      video.onerror = null;
    };
    const fail = (msg: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(msg));
    };
    const done = (value: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(value);
    };

    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.crossOrigin = "anonymous";

    video.onerror = () => fail("Could not load video for thumbnail.");
    video.onloadedmetadata = () => {
      try {
        const target = Math.min(
          Math.max(0, seekToSec),
          Number.isFinite(video.duration) ? Math.max(0, video.duration - 0.05) : seekToSec,
        );
        // If seeking isn't needed, capture now.
        if (Math.abs(video.currentTime - target) < 0.01) {
          capture();
        } else {
          video.currentTime = target;
        }
      } catch {
        // Some codecs need play/seek; try capture anyway.
        capture();
      }
    };
    video.onseeked = () => capture();

    function capture() {
      try {
        const w = video.videoWidth || 0;
        const h = video.videoHeight || 0;
        if (!w || !h) {
          fail("Video has no dimensions.");
          return;
        }
        const maxW = 720;
        const scale = w > maxW ? maxW / w : 1;
        const cw = Math.max(1, Math.round(w * scale));
        const ch = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement("canvas");
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          fail("Could not create canvas.");
          return;
        }
        ctx.drawImage(video, 0, 0, cw, ch);
        done(canvas.toDataURL("image/jpeg", 0.82));
      } catch (err) {
        fail(err instanceof Error ? err.message : "Could not capture thumbnail.");
      }
    }

    // Safety timeout
    window.setTimeout(() => fail("Thumbnail capture timed out."), 8000);
    video.src = url;
    video.load();
  });
}
