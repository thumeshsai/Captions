import { NextResponse } from "next/server";
import { commitCredit, requireUserId } from "@/lib/server/creditsStore";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const userId = await requireUserId();
    const body = (await request.json().catch(() => ({}))) as { reservationId?: unknown };
    const reservationId = typeof body.reservationId === "string" ? body.reservationId : "";
    const result = await commitCredit(userId, reservationId);
    return NextResponse.json({ credits: result.credits, committed: result.committed });
  } catch (e: unknown) {
    const status = typeof (e as { status?: unknown }).status === "number" ? (e as { status: number }).status : 500;
    if (status === 401) return NextResponse.json({ error: "Authentication required.", code: "AUTH_REQUIRED" }, { status: 401 });
    return NextResponse.json({ error: "Could not update credits." }, { status: 500 });
  }
}
