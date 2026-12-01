import type { NormalizedChunkResult, LanguageCode, TranscribeMode } from "@/lib/sarvam/types";

type CacheKey = string;
type CacheValue = {
  itemsByChunk: Map<number, NormalizedChunkResult>;
  updatedAt: number;
};

const MAX_CACHE_KEYS = 50;
const MAX_CHUNKS_PER_KEY = 200;

export const CACHE_TTL_MS = 30 * 60_000;

const cache = new Map<CacheKey, CacheValue>();

export function makeTranscriptionCacheKey(
  fileHash: string,
  mode: TranscribeMode,
  languageCode: LanguageCode,
): CacheKey {
  return `${fileHash}::${languageCode}::${mode}`;
}

function pruneExpired(now = Date.now()): void {
  for (const [key, value] of cache) {
    if (now - value.updatedAt > CACHE_TTL_MS) {
      cache.delete(key);
    }
  }
}

export function getCachedChunkResults(key: CacheKey): Map<number, NormalizedChunkResult> | null {
  pruneExpired();
  const value = cache.get(key);
  if (!value) return null;
  return new Map(value.itemsByChunk);
}

export function setCachedChunkResult(key: CacheKey, chunkIndex: number, result: NormalizedChunkResult): void {
  pruneExpired();

  const existing = cache.get(key);
  if (existing) {
    existing.itemsByChunk.set(chunkIndex, result);
    existing.updatedAt = Date.now();
    return;
  }

  if (cache.size >= MAX_CACHE_KEYS) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }

  const itemsByChunk = new Map<number, NormalizedChunkResult>();
  if (chunkIndex >= 0 && chunkIndex < MAX_CHUNKS_PER_KEY) {
    itemsByChunk.set(chunkIndex, result);
  }
  cache.set(key, { itemsByChunk, updatedAt: Date.now() });
}

export function clearTranscriptionCache(): void {
  cache.clear();
}
