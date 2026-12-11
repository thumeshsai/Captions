import {
  ACTIVE_PROJECT_KEY,
  PROJECTS_KEY,
  PROJECT_DRAFTS_KEY,
  type ProjectEditorDraft,
  type ProjectHandoff,
  type ProjectRecord,
} from "./types";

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
  return safeParse<ProjectHandoff>(window.localStorage.getItem(ACTIVE_PROJECT_KEY));
}

export function writeActiveProject(project: ProjectHandoff): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(ACTIVE_PROJECT_KEY, JSON.stringify(project));
}

export function clearActiveProject(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(ACTIVE_PROJECT_KEY);
}

export function readProjects(): ProjectRecord[] {
  if (typeof window === "undefined") return [];
  const parsed = safeParse<ProjectRecord[]>(window.localStorage.getItem(PROJECTS_KEY));
  if (!Array.isArray(parsed)) return [];
  return parsed.filter((p) => p && typeof p.projectId === "string" && typeof p.name === "string");
}

export function upsertProject(record: ProjectRecord): void {
  if (typeof window === "undefined") return;
  const projects = readProjects();
  const idx = projects.findIndex((p) => p.projectId === record.projectId);
  const next = idx >= 0 ? projects.map((p) => (p.projectId === record.projectId ? { ...p, ...record } : p)) : [record, ...projects];
  window.localStorage.setItem(PROJECTS_KEY, JSON.stringify(next.slice(0, 50)));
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
  const projects = readProjects().filter((p) => p.projectId !== projectId);
  window.localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
  const drafts = readDraftMap();
  if (drafts[projectId]) {
    delete drafts[projectId];
    window.localStorage.setItem(PROJECT_DRAFTS_KEY, JSON.stringify(drafts));
  }
  const active = readActiveProject();
  if (active?.projectId === projectId) clearActiveProject();
}

function readDraftMap(): Record<string, ProjectEditorDraft> {
  if (typeof window === "undefined") return {};
  const parsed = safeParse<Record<string, ProjectEditorDraft>>(window.localStorage.getItem(PROJECT_DRAFTS_KEY));
  if (!parsed || typeof parsed !== "object") return {};
  return parsed;
}

export function readProjectDraft(projectId: string): ProjectEditorDraft | null {
  const drafts = readDraftMap();
  const draft = drafts[projectId];
  if (!draft || draft.projectId !== projectId) return null;
  return draft;
}

export function saveProjectDraft(draft: ProjectEditorDraft): void {
  if (typeof window === "undefined") return;
  const drafts = readDraftMap();
  drafts[draft.projectId] = draft;
  window.localStorage.setItem(PROJECT_DRAFTS_KEY, JSON.stringify(drafts));
}

export function removeProjectDraft(projectId: string): void {
  if (typeof window === "undefined") return;
  const drafts = readDraftMap();
  if (!(projectId in drafts)) return;
  delete drafts[projectId];
  window.localStorage.setItem(PROJECT_DRAFTS_KEY, JSON.stringify(drafts));
}
