import { describe, expect, it, vi } from "vitest";
import {
  CACHE_TTL_MS,
  clearTranscriptionCache,
  getCachedChunkResults,
  makeTranscriptionCacheKey,
  setCachedChunkResult,
} from "./cache";

describe("transcription cache", () => {
  it("stores and retrieves chunk results by file hash + mode + language", () => {
    clearTranscriptionCache();
    const key = makeTranscriptionCacheKey("hash1", "transcribe", "te-IN");
    setCachedChunkResult(key, 0, {
      chunkIndex: 0,
      startSec: 0,
      granularity: "word",
      items: [{ text: "hello", start: 0, end: 1 }],
    });

    const cached = getCachedChunkResults(key);
    expect(cached?.get(0)?.items[0].text).toBe("hello");
    expect(getCachedChunkResults(makeTranscriptionCacheKey("hash1", "translate", "te-IN"))).toBeNull();
  });

  it("expires cached chunks after the TTL", () => {
    vi.useFakeTimers();
    try {
      clearTranscriptionCache();
      vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
      const key = makeTranscriptionCacheKey("hash2", "transcribe", "hi-IN");
      setCachedChunkResult(key, 0, {
        chunkIndex: 0,
        startSec: 0,
        granularity: "word",
        items: [{ text: "नमस्ते", start: 0, end: 1 }],
      });
      expect(getCachedChunkResults(key)).not.toBeNull();

      vi.advanceTimersByTime(CACHE_TTL_MS + 1);
      expect(getCachedChunkResults(key)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
