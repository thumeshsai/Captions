import { NextResponse } from "next/server";
import { requireUserId, reserveCredit } from "@/lib/server/creditsStore";

export const runtime = "nodejs";

export async function POST() {
  try {
    const userId = await requireUserId();
    const result = await reserveCredit(userId);
    if (!result.ok) {
      return NextResponse.json(
        { error: "You've used all 3 free caption generations.", code: "NO_CREDITS", credits: result.credits },
        { status: 403 },
      );
    }
    return NextResponse.json({ credits: result.credits, reservationId: result.reservationId });
  } catch (e: unknown) {
    const status = typeof (e as { status?: unknown }).status === "number" ? (e as { status: number }).status : 500;
    if (status === 401) return NextResponse.json({ error: "Authentication required.", code: "AUTH_REQUIRED" }, { status: 401 });
    return NextResponse.json({ error: "Could not reserve a free generation." }, { status: 500 });
  }
}
