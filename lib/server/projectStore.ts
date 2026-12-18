import { auth } from "@clerk/nextjs/server";

type Json = Record<string, unknown>;

const UPSTASH_URL = process.env.UPSTASH_REDIS_REST_URL;
const UPSTASH_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;

function hasUpstash(): boolean {
  return Boolean(UPSTASH_URL && UPSTASH_TOKEN);
}

export function isServerProjectStoreConfigured(): boolean {
  return hasUpstash();
}

async function upstash<T = unknown>(command: unknown[]): Promise<T> {
  if (!UPSTASH_URL || !UPSTASH_TOKEN) throw new Error("Server project store is not configured");
  const res = await fetch(`${UPSTASH_URL}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${UPSTASH_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(command),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Upstash error (${res.status})`);
  const data = (await res.json()) as { result?: T; error?: string };
  if (data.error) throw new Error(data.error);
  return data.result as T;
}

export async function requireUserId(): Promise<string> {
  const { userId } = await auth();
  if (!userId) throw Object.assign(new Error("AUTH_REQUIRED"), { status: 401 });
  return userId;
}

function projectsKey(userId: string) {
  return `captionstudio:user:${userId}:projects`;
}
function draftKey(userId: string, projectId: string) {
  return `captionstudio:user:${userId}:draft:${projectId}`;
}

export async function listProjects(userId: string): Promise<Json[]> {
  const raw = await upstash<string | null>(["GET", projectsKey(userId)]);
  if (!raw) return [];
  try { const parsed = JSON.parse(raw); return Array.isArray(parsed) ? parsed : []; } catch { return []; }
}

export async function putProjects(userId: string, projects: Json[]): Promise<void> {
  await upstash(["SET", projectsKey(userId), JSON.stringify(projects.slice(0, 100))]);
}

export async function getDraft(userId: string, projectId: string): Promise<Json | null> {
  const raw = await upstash<string | null>(["GET", draftKey(userId, projectId)]);
  if (!raw) return null;
  try { return JSON.parse(raw) as Json; } catch { return null; }
}

export async function putDraft(userId: string, projectId: string, draft: Json): Promise<void> {
  // Enforce ownership by keying under the authenticated user.
  if (draft.projectId !== projectId) throw Object.assign(new Error("PROJECT_ID_MISMATCH"), { status: 400 });
  await upstash(["SET", draftKey(userId, projectId), JSON.stringify(draft)]);
}

export async function deleteDraft(userId: string, projectId: string): Promise<void> {
  await upstash(["DEL", draftKey(userId, projectId)]);
}
