import { NextResponse } from "next/server";
import { getCredits, requireUserId } from "@/lib/server/creditsStore";

export const runtime = "nodejs";

export async function GET() {
  try {
    const userId = await requireUserId();
    const credits = await getCredits(userId);
    return NextResponse.json({ credits });
  } catch (e: unknown) {
    const status = typeof (e as { status?: unknown }).status === "number" ? (e as { status: number }).status : 500;
    if (status === 401) return NextResponse.json({ error: "Authentication required.", code: "AUTH_REQUIRED" }, { status: 401 });
    return NextResponse.json({ error: "Could not load credits." }, { status: 500 });
  }
}
