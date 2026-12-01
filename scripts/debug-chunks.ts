import { buildCues } from "../lib/subtitles/cues";
import type { TranscriptItem } from "../lib/sarvam/types";
import { readFile } from "node:fs/promises";

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

async function loadItems(): Promise<TranscriptItem[]> {
  const arg = process.argv[2];
  if (arg) {
    const raw = await readFile(arg, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) return parsed as TranscriptItem[];
    if (parsed && typeof parsed === "object" && Array.isArray((parsed as { items?: unknown }).items)) {
      return (parsed as { items: TranscriptItem[] }).items;
    }
    throw new Error("JSON must be an array of {text,start,end} or {items:[...]}");
  }

  // Built-in sample for quick verification.
  return [
    { text: "Namaste", start: 0.1, end: 0.45 },
    { text: "welcome", start: 0.48, end: 0.82 },
    { text: "to", start: 0.85, end: 0.95 },
    { text: "SubtitleStudio.", start: 0.98, end: 1.45 },
    { text: "Short", start: 1.7, end: 1.95 },
    { text: "chunks", start: 1.98, end: 2.3 },
    { text: "stay", start: 2.33, end: 2.5 },
    { text: "in", start: 2.53, end: 2.62 },
    { text: "sync.", start: 2.65, end: 3.0 },
  ];
}

async function main() {
  const items = await loadItems();
  const cues = buildCues(items, "word");
  const durations = cues.map((cue) => cue.end - cue.start);
  const total = cues.length;
  const avg = total ? durations.reduce((sum, value) => sum + value, 0) / total : 0;
  const med = median(durations);
  const longest = cues.reduce(
    (best, cue) => (cue.end - cue.start > best.duration ? { cue, duration: cue.end - cue.start } : best),
    { cue: cues[0], duration: cues[0] ? cues[0].end - cues[0].start : 0 },
  );

  console.log("start - end | text");
  for (const cue of cues.slice(0, 30)) {
    console.log(`${cue.start.toFixed(3)} - ${cue.end.toFixed(3)} | ${cue.text}`);
  }
  console.log("");
  console.log(`Total chunks: ${total}`);
  console.log(`Average duration: ${avg.toFixed(3)}s`);
  console.log(`Median duration: ${med.toFixed(3)}s`);
  if (longest.cue) {
    console.log(
      `Longest chunk: ${longest.duration.toFixed(3)}s | ${longest.cue.start.toFixed(3)} - ${longest.cue.end.toFixed(3)} | ${longest.cue.text}`,
    );
  }
}

void main();
