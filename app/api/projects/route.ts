import { NextResponse } from "next/server";
import { isServerProjectStoreConfigured, listProjects, putProjects, requireUserId } from "@/lib/server/projectStore";

export async function GET() {
  try {
    const userId = await requireUserId();
    if (!isServerProjectStoreConfigured()) {
      return NextResponse.json({ error: "Server project store not configured", code: "STORE_NOT_CONFIGURED" }, { status: 503 });
    }
    const projects = await listProjects(userId);
    return NextResponse.json({ projects });
  } catch (e: unknown) {
    const status = typeof (e as { status?: unknown }).status === "number" ? (e as { status: number }).status : 500;
    if (status === 401) return NextResponse.json({ error: "Authentication required.", code: "AUTH_REQUIRED" }, { status: 401 });
    return NextResponse.json({ error: "Could not load projects." }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const userId = await requireUserId();
    if (!isServerProjectStoreConfigured()) {
      return NextResponse.json({ error: "Server project store not configured", code: "STORE_NOT_CONFIGURED" }, { status: 503 });
    }
    const body = (await request.json()) as { projects?: unknown };
    if (!Array.isArray(body.projects)) {
      return NextResponse.json({ error: "Invalid projects payload." }, { status: 400 });
    }
    const projects = body.projects.filter(
      (p): p is Record<string, unknown> => !!p && typeof p === "object" && typeof (p as { projectId?: unknown }).projectId === "string",
    );
    if (projects.length !== body.projects.length) {
      return NextResponse.json({ error: "Invalid projects payload." }, { status: 400 });
    }
    // Only store records owned by this authenticated user context (server keys by userId).
    await putProjects(userId, projects);
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    const status = typeof (e as { status?: unknown }).status === "number" ? (e as { status: number }).status : 500;
    if (status === 401) return NextResponse.json({ error: "Authentication required.", code: "AUTH_REQUIRED" }, { status: 401 });
    return NextResponse.json({ error: "Could not save projects." }, { status: 500 });
  }
}
