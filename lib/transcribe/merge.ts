import type { NormalizedChunkResult, TranscriptItem } from "@/lib/sarvam/types";
import type { ChunkState } from "./types";

function itemStart(item: TranscriptItem): number {
  if (typeof item.start === "number") return item.start;
  if (typeof item.end === "number") return item.end;
  return Number.POSITIVE_INFINITY;
}

/**
 * Merge successful chunk results in time order. Chunk index is the primary
 * ordering key because chunk boundaries are already time-ordered; timestamps
 * are the secondary key for safety.
 */
export function mergeChunkResults(chunks: ChunkState[]): TranscriptItem[] {
  const withResults = chunks
    .filter((chunk): chunk is ChunkState & { result: NormalizedChunkResult } => chunk.result !== null)
    .slice()
    .sort((a, b) => a.chunkIndex - b.chunkIndex);

  const items: TranscriptItem[] = [];
  for (const chunk of withResults) {
    const chunkItems = chunk.result.items
      .slice()
      .sort((a, b) => itemStart(a) - itemStart(b));
    items.push(...chunkItems);
  }

  return items;
}
