import { NextResponse } from "next/server";
import { deleteDraft, getDraft, isServerProjectStoreConfigured, putDraft, requireUserId } from "@/lib/server/projectStore";

export async function GET(_request: Request, ctx: { params: Promise<{ projectId: string }> }) {
  try {
    const userId = await requireUserId();
    if (!isServerProjectStoreConfigured()) {
      return NextResponse.json({ error: "Server project store not configured", code: "STORE_NOT_CONFIGURED" }, { status: 503 });
    }
    const { projectId } = await ctx.params;
    const draft = await getDraft(userId, projectId);
    return NextResponse.json({ draft });
  } catch (e: unknown) {
    const status = typeof (e as { status?: unknown }).status === "number" ? (e as { status: number }).status : 500;
    if (status === 401) return NextResponse.json({ error: "Authentication required.", code: "AUTH_REQUIRED" }, { status: 401 });
    return NextResponse.json({ error: "Could not load draft." }, { status: 500 });
  }
}

export async function PUT(request: Request, ctx: { params: Promise<{ projectId: string }> }) {
  try {
    const userId = await requireUserId();
    if (!isServerProjectStoreConfigured()) {
      return NextResponse.json({ error: "Server project store not configured", code: "STORE_NOT_CONFIGURED" }, { status: 503 });
    }
    const { projectId } = await ctx.params;
    const body = (await request.json()) as { draft?: unknown };
    if (!body.draft || typeof body.draft !== "object") {
      return NextResponse.json({ error: "Invalid draft payload." }, { status: 400 });
    }
    await putDraft(userId, projectId, body.draft as Record<string, unknown>);
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    const status = typeof (e as { status?: unknown }).status === "number" ? (e as { status: number }).status : 500;
    if (status === 401) return NextResponse.json({ error: "Authentication required.", code: "AUTH_REQUIRED" }, { status: 401 });
    if (status === 400) return NextResponse.json({ error: "Invalid draft payload." }, { status: 400 });
    return NextResponse.json({ error: "Could not save draft." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, ctx: { params: Promise<{ projectId: string }> }) {
  try {
    const userId = await requireUserId();
    if (!isServerProjectStoreConfigured()) {
      return NextResponse.json({ error: "Server project store not configured", code: "STORE_NOT_CONFIGURED" }, { status: 503 });
    }
    const { projectId } = await ctx.params;
    await deleteDraft(userId, projectId);
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    const status = typeof (e as { status?: unknown }).status === "number" ? (e as { status: number }).status : 500;
    if (status === 401) return NextResponse.json({ error: "Authentication required.", code: "AUTH_REQUIRED" }, { status: 401 });
    return NextResponse.json({ error: "Could not delete draft." }, { status: 500 });
  }
}
