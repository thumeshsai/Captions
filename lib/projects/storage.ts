import {
  ACTIVE_PROJECT_KEY,
  PROJECTS_KEY,
  PROJECT_DRAFTS_KEY,
  type ProjectEditorDraft,
  type ProjectHandoff,
  type ProjectRecord,
} from "./types";
import { isProjectHandoff, parseProjectDraft, parseProjectRecords } from "./schema";

let storageScope: string | null = null;

export function setProjectStorageScope(userId: string | null | undefined): void {
  storageScope = typeof userId === "string" && userId.trim() ? userId.trim() : null;
}

export function getProjectStorageScope(): string | null {
  return storageScope;
}

function scopedKey(base: string): string {
  return storageScope ? `${base}::${storageScope}` : base;
}

function safeParse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function makeProjectId(): string {
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function readActiveProject(): ProjectHandoff | null {
  if (typeof window === "undefined") return null;
  if (!storageScope) return null;
  const key = scopedKey(ACTIVE_PROJECT_KEY);
  // Per-tab session storage prevents one tab (e.g. sample editor) from hijacking another tab's active project.
  const sessionParsed = safeParse<unknown>(window.sessionStorage.getItem(key));
  if (isProjectHandoff(sessionParsed)) return sessionParsed;
  // One-time migration from legacy shared localStorage key.
  const legacyParsed = safeParse<unknown>(window.localStorage.getItem(key));
  if (isProjectHandoff(legacyParsed)) {
    try { window.sessionStorage.setItem(key, JSON.stringify(legacyParsed)); } catch {}
    try { window.localStorage.removeItem(key); } catch {}
    return legacyParsed;
  }
  return null;
}

export function writeActiveProject(project: ProjectHandoff): void {
  if (typeof window === "undefined") return;
  if (!storageScope) return;
  const key = scopedKey(ACTIVE_PROJECT_KEY);
  try { window.sessionStorage.setItem(key, JSON.stringify(project)); } catch {}
  // Remove legacy shared key so it cannot leak across tabs.
  try { window.localStorage.removeItem(key); } catch {}
}

export function clearActiveProject(): void {
  if (typeof window === "undefined") return;
  if (!storageScope) return;
  const key = scopedKey(ACTIVE_PROJECT_KEY);
  try { window.sessionStorage.removeItem(key); } catch {}
  try { window.localStorage.removeItem(key); } catch {}
}

export function readProjects(): ProjectRecord[] {
  if (typeof window === "undefined") return [];
  if (!storageScope) return [];
  const parsed = safeParse<unknown>(window.localStorage.getItem(scopedKey(PROJECTS_KEY)));
  return parseProjectRecords(parsed);
}

function isQuotaError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const name = (error as { name?: unknown }).name;
  const message = (error as { message?: unknown }).message;
  return name === "QuotaExceededError" || name === "NS_ERROR_DOM_QUOTA_REACHED" || (typeof message === "string" && message.toLowerCase().includes("quota"));
}

function setLocalStorageSafe(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch (error) {
    if (isQuotaError(error)) {
      const quotaError = new Error("Local storage is full. Delete old projects or exported drafts, then try again.");
      quotaError.name = "QuotaExceededError";
      throw quotaError;
    }
    throw error;
  }
}

export function upsertProject(record: ProjectRecord): void {
  if (typeof window === "undefined") return;
  if (!storageScope) return;
  const projects = readProjects();
  const idx = projects.findIndex((p) => p.projectId === record.projectId);
  const next = idx >= 0 ? projects.map((p) => (p.projectId === record.projectId ? { ...p, ...record } : p)) : [record, ...projects];
  const capped = next.slice(0, 50);
  setLocalStorageSafe(scopedKey(PROJECTS_KEY), JSON.stringify(capped));
  // Best-effort server sync (no-op if store not configured / unauthenticated).
  void import("./serverSync").then(({ pushProjectsToServer }) => pushProjectsToServer(capped)).catch(() => undefined);
}

export function touchProject(project: ProjectHandoff): ProjectRecord {
  const now = new Date().toISOString();
  const existing = readProjects().find((p) => p.projectId === project.projectId);
  const record: ProjectRecord = {
    ...(existing ?? {}),
    ...project,
    status: project.projectType === "sample" ? "sample" : (existing?.status ?? "draft"),
    createdAt: existing?.createdAt ?? project.createdAt,
    updatedAt: now,
    lastEditedAt: existing?.lastEditedAt ?? now,
    lastOpenedAt: now,
  };
  upsertProject(record);
  return record;
}

export function setProjectHiddenFromRecent(projectId: string, hidden: boolean): void {
  const existing = readProjects().find((p) => p.projectId === projectId);
  if (!existing) return;
  upsertProject({
    ...existing,
    hiddenFromRecent: hidden,
    removedFromRecentAt: hidden ? new Date().toISOString() : undefined,
    updatedAt: new Date().toISOString(),
  });
}

export function deleteProject(projectId: string): void {
  if (typeof window === "undefined") return;
  if (!storageScope) return;
  const projects = readProjects().filter((p) => p.projectId !== projectId);
  setLocalStorageSafe(scopedKey(PROJECTS_KEY), JSON.stringify(projects));
  const drafts = readDraftMap();
  if (drafts[projectId]) {
    delete drafts[projectId];
    setLocalStorageSafe(scopedKey(PROJECT_DRAFTS_KEY), JSON.stringify(drafts));
  }
  const active = readActiveProject();
  if (active?.projectId === projectId) clearActiveProject();
}

function readDraftMap(): Record<string, ProjectEditorDraft> {
  if (typeof window === "undefined") return {};
  if (!storageScope) return {};
  const parsed = safeParse<Record<string, ProjectEditorDraft>>(window.localStorage.getItem(scopedKey(PROJECT_DRAFTS_KEY)));
  if (!parsed || typeof parsed !== "object") return {};
  return parsed;
}

export function readProjectDraft(projectId: string): ProjectEditorDraft | null {
  const drafts = readDraftMap();
  const draft = drafts[projectId];
  if (!draft || draft.projectId !== projectId) return null;
  return parseProjectDraft(draft);
}

export function saveProjectDraft(draft: ProjectEditorDraft): void {
  if (typeof window === "undefined") return;
  if (!storageScope) return;
  const drafts = readDraftMap();
  drafts[draft.projectId] = draft;
  try {
    setLocalStorageSafe(scopedKey(PROJECT_DRAFTS_KEY), JSON.stringify(drafts));
  } catch (error) {
    // If full, try saving only this draft (drop stale drafts) before failing.
    if (isQuotaError(error)) {
      try {
        setLocalStorageSafe(scopedKey(PROJECT_DRAFTS_KEY), JSON.stringify({ [draft.projectId]: draft }));
        void import("./serverSync").then(({ pushDraftToServer }) => pushDraftToServer(draft)).catch(() => undefined);
        return;
      } catch {
        /* fall through */
      }
    }
    throw error;
  }
  void import("./serverSync").then(({ pushDraftToServer }) => pushDraftToServer(draft)).catch(() => undefined);
}

export function removeProjectDraft(projectId: string): void {
  if (typeof window === "undefined") return;
  if (!storageScope) return;
  const drafts = readDraftMap();
  if (!(projectId in drafts)) return;
  delete drafts[projectId];
  setLocalStorageSafe(scopedKey(PROJECT_DRAFTS_KEY), JSON.stringify(drafts));
}
export function writePendingHandoff(project: ProjectHandoff): void {
  if (typeof window === "undefined") return;
  const key = "captionstudio.pendingHandoff.v1";
  try { window.sessionStorage.setItem(key, JSON.stringify(project)); } catch {}
  // Clean up legacy shared key.
  try { window.localStorage.removeItem(key); } catch {}
}

export function readPendingHandoff(): ProjectHandoff | null {
  if (typeof window === "undefined") return null;
  const key = "captionstudio.pendingHandoff.v1";
  const sessionParsed = safeParse<unknown>(window.sessionStorage.getItem(key));
  if (isProjectHandoff(sessionParsed)) return sessionParsed;
  const legacyParsed = safeParse<unknown>(window.localStorage.getItem(key));
  if (isProjectHandoff(legacyParsed)) {
    try { window.sessionStorage.setItem(key, JSON.stringify(legacyParsed)); } catch {}
    try { window.localStorage.removeItem(key); } catch {}
    return legacyParsed;
  }
  return null;
}

export function clearPendingHandoff(): void {
  if (typeof window === "undefined") return;
  const key = "captionstudio.pendingHandoff.v1";
  try { window.sessionStorage.removeItem(key); } catch {}
  try { window.localStorage.removeItem(key); } catch {}
}
