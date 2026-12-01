import { describe, expect, it } from "vitest";
import { mergeChunkResults } from "./merge";
import type { ChunkState } from "./types";

describe("mergeChunkResults", () => {
  it("merges successful chunks in time order", () => {
    const chunks: ChunkState[] = [
      {
        chunkIndex: 1,
        startSec: 28,
        durationSec: 28,
        status: "done",
        error: null,
        attempt: 1,
        result: {
          chunkIndex: 1,
          startSec: 28,
          granularity: "word",
          items: [{ text: "world", start: 29, end: 30 }],
        },
      },
      {
        chunkIndex: 0,
        startSec: 0,
        durationSec: 28,
        status: "done",
        error: null,
        attempt: 1,
        result: {
          chunkIndex: 0,
          startSec: 0,
          granularity: "word",
          items: [{ text: "hello", start: 1, end: 2 }],
        },
      },
      {
        chunkIndex: 2,
        startSec: 56,
        durationSec: 10,
        status: "error",
        error: "boom",
        attempt: 1,
        result: null,
      },
    ];

    expect(mergeChunkResults(chunks).map((i) => i.text)).toEqual(["hello", "world"]);
  });
});
