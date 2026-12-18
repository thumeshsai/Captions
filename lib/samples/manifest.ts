import type { Cue, WordsPerLine } from "@/lib/subtitles/types";
import type { LanguageCode, TranscribeMode, TranscriptItem } from "@/lib/sarvam/types";

export type SampleCaptionsFile = {
  items: TranscriptItem[];
  cues: Cue[];
  wordsPerLine: WordsPerLine;
};

/** Manifest entry used by the dashboard sample cards (public/samples/manifest.json shape). */
export type SampleCardManifest = {
  id: string;
  mode: TranscribeMode;
  languageCode: LanguageCode;
  title: string;
  description: string;
  durationSec: number;
  /** Public path under /samples/ */
  video: string;
  /** Public path under /samples/ */
  poster: string;
  /** Public path under /samples/ */
  captions: string;
};

/**
 * Real sample entries. Files may be added later under public/samples/.
 * Missing video/poster/captions must be handled gracefully by the UI.
 */
export const SAMPLE_CARDS: SampleCardManifest[] = [
  {
    id: "demo",
    mode: "transcribe",
    languageCode: "te-IN",
    title: "Demo",
    description: "Demo sample reel",
    durationSec: 43,
    video: "/samples/Demo.mp4",
    poster: "/samples/optimized/Demo-poster.jpg",
    captions: "/samples/captions/Demo.native.json",
  },
  {
    id: "sample-native",
    mode: "transcribe",
    languageCode: "te-IN",
    title: "Native",
    description: "Telugu script",
    durationSec: 30,
    video: "/samples/Native.mp4",
    poster: "/samples/optimized/Native-poster.jpg",
    captions: "/samples/captions/native.json",
  },
  {
    id: "sample-roman",
    mode: "translit",
    languageCode: "te-IN",
    title: "Roman",
    description: "Tenglish letters",
    durationSec: 30,
    video: "/samples/Roman.mp4",
    poster: "",
    captions: "/samples/captions/roman.json",
  },
  {
    id: "sample-telugu",
    mode: "transcribe",
    languageCode: "te-IN",
    title: "Telugu",
    description: "Telugu reel sample",
    durationSec: 30,
    video: "/samples/Telugu.mp4",
    poster: "",
    captions: "/samples/captions/native.json",
  },
  {
    id: "sample-mixed",
    mode: "codemix",
    languageCode: "te-IN",
    title: "Mixed",
    description: "Telugu + English",
    durationSec: 30,
    video: "/samples/Mixed.mp4",
    poster: "",
    captions: "/samples/captions/mixed.json",
  },
  {
    id: "sample-english",
    mode: "translate",
    languageCode: "en-IN",
    title: "English",
    description: "Translated captions",
    durationSec: 30,
    video: "/samples/English.mp4",
    poster: "",
    captions: "/samples/captions/english.json",
  },
];

/** Carousel samples (excludes demo, which is shown in the Sample Editor). */
export const CAROUSEL_SAMPLES = SAMPLE_CARDS.filter((s) => s.id !== "demo");

/** Back-compat name used by older code paths. */
export const SAMPLE_PROJECTS = SAMPLE_CARDS;
export type SampleProjectManifest = SampleCardManifest;
