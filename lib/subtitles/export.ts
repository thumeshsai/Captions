import type { Cue } from "./types";

function hoursPart(totalSeconds: number): number {
  return Math.floor(totalSeconds / 3600);
}

function minutesPart(totalSeconds: number): number {
  return Math.floor((totalSeconds % 3600) / 60);
}

function secondsPart(totalSeconds: number): number {
  return Math.floor(totalSeconds % 60);
}

function millisPart(totalSeconds: number): number {
  // Round microseconds away before flooring to avoid IEEE-754 truncation (1.23 -> 229ms).
  return Math.floor(Math.round((totalSeconds % 1) * 1_000_000) / 1000);
}

function pad(value: number, size = 2): string {
  return String(Math.floor(value)).padStart(size, "0");
}

export function formatTimestamp(seconds: number, separator: "," | "." = ","): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  return `${pad(hoursPart(safe))}:${pad(minutesPart(safe))}:${pad(secondsPart(safe))}${separator}${pad(millisPart(safe), 3)}`;
}

export function cuesToSrt(cues: Cue[]): string {
  return cues
    .map((cue, i) => {
      const text = cue.text.trim() || " ";
      return `${i + 1}\n${formatTimestamp(cue.start, ",")} --> ${formatTimestamp(cue.end, ",")}\n${text}`;
    })
    .join("\n\n");
}

export function cuesToVtt(cues: Cue[]): string {
  return `WEBVTT\n\n${cues
    .map((cue) => `${formatTimestamp(cue.start, ".")} --> ${formatTimestamp(cue.end, ".")}\n${cue.text.trim() || " "}`)
    .join("\n\n")}`;
}

function formatAssTimestamp(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const cs = Math.floor(Math.round((safe % 1) * 1000) / 10);
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

function escapeAssText(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/\{/g, "(").replace(/\}/g, ")").replace(/\n/g, "\\N");
}

export function cuesToAss(cues: Cue[]): string {
  const head = `[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding
Style: Cap,Arial,56,&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,1,0,0,0,100,100,0,0,1,2,1,2,40,40,140,1

[Events]
Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text`;
  const events = cues.map(
    (cue) =>
      `Dialogue: 0,${formatAssTimestamp(cue.start)},${formatAssTimestamp(cue.end)},Cap,,0,0,0,,${escapeAssText(cue.text.trim() || " ")}`,
  );
  return `${head}\n${events.join("\n")}`;
}

export function transcriptFromCues(cues: Cue[]): string {
  return cues
    .map((cue) => cue.text.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean)
    .join(" ");
}

export function toDownloadBaseName(name: string): string {
  const withoutExtension = name.replace(/\.[^.]+$/, "");
  return (
    withoutExtension
      .replace(/[<>:"/\\|?*\u0000-\u001F]+/g, "-")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "subtitles"
  );
}

export function downloadCueFile(
  cues: Cue[],
  format: "srt" | "vtt" | "ass",
  addBom = false,
  baseName = "subtitles",
): void {
  if (typeof document === "undefined") return;

  const content = format === "srt" ? cuesToSrt(cues) : format === "vtt" ? cuesToVtt(cues) : cuesToAss(cues);
  const prefix = addBom ? "\uFEFF" : "";
  const type =
    format === "srt" ? "application/x-subrip" : format === "vtt" ? "text/vtt" : "text/x-ssa";
  const blob = new Blob([prefix + content], { type: `${type};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${toDownloadBaseName(baseName)}.${format}`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyTranscript(cues: Cue[]): Promise<void> {
  const text = transcriptFromCues(cues);
  if (!text || typeof navigator === "undefined" || !navigator.clipboard) return;
  await navigator.clipboard.writeText(text);
}
