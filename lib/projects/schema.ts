import type { ProjectRecord, ProjectEditorDraft, ProjectHandoff } from "./types";

export const PROJECT_SCHEMA_VERSION = 1;

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

function isString(v: unknown): v is string {
  return typeof v === "string";
}

function isNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

export function isProjectHandoff(v: unknown): v is ProjectHandoff {
  if (!isObject(v)) return false;
  return isString(v.projectId) && isString(v.name) && isString(v.createdAt) && isString(v.updatedAt)
    && (v.projectType === "upload" || v.projectType === "sample");
}

export function isProjectRecord(v: unknown): v is ProjectRecord {
  if (!isProjectHandoff(v)) return false;
  return isString((v as Record<string, unknown>).status) && isString((v as Record<string, unknown>).lastOpenedAt);
}

export function isProjectEditorDraft(v: unknown): v is ProjectEditorDraft {
  if (!isObject(v)) return false;
  return v.version === PROJECT_SCHEMA_VERSION
    && isString(v.projectId)
    && (v.projectType === "upload" || v.projectType === "sample")
    && isString(v.name)
    && isString(v.createdAt)
    && isString(v.updatedAt)
    && isString(v.lastSavedAt)
    && isString(v.fileName)
    && (v.mediaKind === "video" || v.mediaKind === "audio")
    && isNumber(v.durationSec)
    && Array.isArray(v.cues)
    && (v.effects === undefined || Array.isArray(v.effects));
}

export function parseProjectRecords(raw: unknown): ProjectRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isProjectRecord);
}

export function parseProjectDraft(raw: unknown): ProjectEditorDraft | null {
  return isProjectEditorDraft(raw) ? raw : null;
}
