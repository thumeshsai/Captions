import type { Cue, WordsPerLine } from "@/lib/subtitles/types";
import type { LanguageCode, TranscribeMode, TranscriptItem } from "@/lib/sarvam/types";
import type { CaptionSettings } from "@/lib/timeline/types";
import type { VideoEffect } from "@/lib/effects/types";

export type ProjectType = "upload" | "sample";

export type ProjectStatus = "draft" | "exported" | "in_progress" | "sample";

export type StyleCacheEntry = { items: TranscriptItem[]; cues: Cue[]; wordsPerLine: WordsPerLine };
export type StyleCache = Partial<Record<string, StyleCacheEntry>>;

export type ProjectHandoff = {
  projectId: string;
  projectType: ProjectType;
  name: string;
  createdAt: string;
  updatedAt: string;
  /** For sample projects: id in the sample manifest. */
  sampleId?: string;
  /** For sample projects: selected caption JSON path (overrides manifest default). */
  sampleCaptionsFile?: string;
  /** For sample projects: selected mode for the chosen caption file. */
  sampleMode?: TranscribeMode;
  /** For sample projects: selected language for the chosen caption file. */
  sampleLanguageCode?: LanguageCode;
  /** For upload projects: original media file name. */
  fileName?: string;
  /** For upload projects: media kind. */
  mediaKind?: "video" | "audio";
  /** For upload projects: duration seconds. */
  durationSec?: number;
};

export type ProjectRecord = ProjectHandoff & {
  status: ProjectStatus;
  lastOpenedAt: string;
  lastSavedAt?: string;
  lastEditedAt?: string;
  thumbnailDataUrl?: string;
  selectedOutputStyle?: TranscribeMode;
  selectedTemplate?: string;
  exportStatus?: "none" | "exported";
  lastExportedAt?: string;
  lastExportedFileName?: string;
  hasUnexportedChanges?: boolean;
  hiddenFromRecent?: boolean;
  removedFromRecentAt?: string;
};

export type ProjectEditorDraft = {
  version: 1;
  projectId: string;
  projectType: ProjectType;
  name: string;
  createdAt: string;
  updatedAt: string;
  lastSavedAt: string;
  status: ProjectStatus;
  // video/media
  fileName: string;
  mediaKind: "video" | "audio";
  durationSec: number;
  videoWidth?: number;
  videoHeight?: number;
  thumbnailDataUrl?: string;
  // captions/transcript
  languageCode: LanguageCode;
  mode: TranscribeMode;
  wordsPerLine: WordsPerLine;
  keyterms: string;
  addBom: boolean;
  captionSettings: CaptionSettings;
  cues: Cue[];
  effects?: VideoEffect[];
  transcriptItems: TranscriptItem[];
  transcriptMeta: { fileName: string; mode: TranscribeMode; languageCode: LanguageCode } | null;
  styleCache: StyleCache;
  waveformPeaks: number[];
  // export metadata
  exportStatus: "none" | "exported";
  lastExportedAt?: string;
  lastExportedFileName?: string;
  hasUnexportedChanges?: boolean;
};

export const ACTIVE_PROJECT_KEY = "captionstudios.activeProject.v1";
export const PROJECTS_KEY = "captionstudios.projects.v1";
export const PROJECT_DRAFTS_KEY = "captionstudios.projectDrafts.v1";
