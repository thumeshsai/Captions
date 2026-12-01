import { describe, expect, it } from "vitest";
import {
  MAX_DURATION_SECONDS,
  MAX_FILE_SIZE_BYTES,
  formatBytes,
  formatDuration,
  getMediaKind,
  validateMediaFile,
} from "./validate";

describe("getMediaKind", () => {
  it("uses the MIME type when available", () => {
    expect(getMediaKind({ name: "clip.bin", type: "video/mp4" })).toBe("video");
    expect(getMediaKind({ name: "clip.bin", type: "audio/mpeg" })).toBe("audio");
  });

  it("falls back to known extensions for generic MIME types", () => {
    expect(getMediaKind({ name: "Reel.MOV", type: "" })).toBe("video");
    expect(getMediaKind({ name: "voice.M4A", type: "application/octet-stream" })).toBe("audio");
  });

  it("rejects unknown files", () => {
    expect(getMediaKind({ name: "notes.pdf", type: "application/pdf" })).toBeNull();
  });
});

describe("validateMediaFile", () => {
  it("accepts a normal clip", () => {
    expect(
      validateMediaFile({ name: "reel.mp4", type: "video/mp4", size: 12_000_000 }),
    ).toBeNull();
  });

  it("rejects empty, unsupported and oversized files", () => {
    expect(validateMediaFile({ name: "empty.mp4", type: "video/mp4", size: 0 })).toContain(
      "empty",
    );
    expect(validateMediaFile({ name: "notes.pdf", type: "application/pdf", size: 2048 })).toContain(
      "isn't supported",
    );
    expect(
      validateMediaFile({
        name: "huge.mp4",
        type: "video/mp4",
        size: MAX_FILE_SIZE_BYTES + 1,
      }),
    ).toContain("limit");
  });
});

describe("formatDuration", () => {
  it("formats minutes and hours", () => {
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(7.6)).toBe("0:08");
    expect(formatDuration(180)).toBe("3:00");
    expect(formatDuration(3671)).toBe("1:01:11");
  });

  it("handles invalid input", () => {
    expect(formatDuration(Number.NaN)).toBe("0:00");
    expect(formatDuration(-4)).toBe("0:00");
  });

  it("exposes the three minute limit", () => {
    expect(MAX_DURATION_SECONDS).toBe(180);
  });
});

describe("formatBytes", () => {
  it("formats readable sizes", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(900)).toBe("900 B");
    expect(formatBytes(1024)).toBe("1.0 KB");
    expect(formatBytes(200 * 1024 * 1024)).toBe("200 MB");
  });
});
