import type { ProjectEditorDraft, ProjectRecord } from "./types";

type ServerSyncState = "unknown" | "available" | "unconfigured" | "unauthorized";
let serverSyncState: ServerSyncState = "unknown";

async function safeJson<T>(res: Response): Promise<T | null> {
  try { return (await res.json()) as T; } catch { return null; }
}

function noteSyncResponse(res: Response, body: unknown): boolean {
  if (res.ok) {
    serverSyncState = "available";
    return true;
  }
  const code = typeof body === "object" && body && "code" in body ? (body as { code?: unknown }).code : undefined;
  if (res.status === 503 && code === "STORE_NOT_CONFIGURED") {
    serverSyncState = "unconfigured";
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("captionstudio:server-sync-state", { detail: serverSyncState }));
    return false;
  }
  if (res.status === 401) {
    serverSyncState = "unauthorized";
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("captionstudio:server-sync-state", { detail: serverSyncState }));
    return false;
  }
  return false;
}

function canAttemptServerSync(): boolean {
  return serverSyncState !== "unconfigured" && serverSyncState !== "unauthorized";
}

export function getServerSyncState(): ServerSyncState {
  return serverSyncState;
}

export async function pushProjectsToServer(projects: ProjectRecord[]): Promise<boolean> {
  if (typeof window === "undefined" || !canAttemptServerSync()) return false;
  try {
    const res = await fetch("/api/projects", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ projects }),
      credentials: "same-origin",
    });
    const body = await safeJson<{ code?: string }>(res.clone());
    return noteSyncResponse(res, body);
  } catch {
    return false;
  }
}

export async function pullProjectsFromServer(): Promise<ProjectRecord[] | null> {
  if (typeof window === "undefined" || !canAttemptServerSync()) return null;
  try {
    const res = await fetch("/api/projects", { method: "GET", credentials: "same-origin", cache: "no-store" });
    const body = await safeJson<{ projects?: ProjectRecord[]; code?: string }>(res.clone());
    if (!noteSyncResponse(res, body)) return null;
    return Array.isArray((body as { projects?: unknown } | null)?.projects) ? ((body as { projects: ProjectRecord[] }).projects) : null;
  } catch {
    return null;
  }
}

export async function pushDraftToServer(draft: ProjectEditorDraft): Promise<boolean> {
  if (typeof window === "undefined" || !canAttemptServerSync()) return false;
  try {
    const res = await fetch(`/api/projects/${encodeURIComponent(draft.projectId)}/draft`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ draft }),
      credentials: "same-origin",
    });
    const body = await safeJson<{ code?: string }>(res.clone());
    return noteSyncResponse(res, body);
  } catch {
    return false;
  }
}

const MIGRATION_FLAG_PREFIX = "captionstudio.serverSync.migrated.v1";

export async function migrateLocalProjectsToServerIfNeeded(userId: string, localProjects: ProjectRecord[]): Promise<void> {
  if (typeof window === "undefined") return;
  const flag = `${MIGRATION_FLAG_PREFIX}::${userId}`;
  try {
    if (window.localStorage.getItem(flag) === "1") return;
    if (localProjects.length === 0) {
      // Nothing to push; mark as migrated to avoid repeated attempts.
      window.localStorage.setItem(flag, "1");
      return;
    }
    const ok = await pushProjectsToServer(localProjects);
    if (ok) window.localStorage.setItem(flag, "1");
  } catch {
    // no-op (store may be unconfigured)
  }
}
