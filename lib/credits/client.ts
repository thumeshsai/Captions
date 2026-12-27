export type CreditsState = { total: number; used: number; remaining: number };

export async function fetchCredits(): Promise<CreditsState | null> {
  try {
    const res = await fetch("/api/credits", { credentials: "same-origin", cache: "no-store" });
    const data = (await res.json().catch(() => null)) as { credits?: CreditsState } | null;
    if (!res.ok || !data?.credits) return null;
    return data.credits;
  } catch {
    return null;
  }
}

export async function reserveGenerationCredit(): Promise<{ ok: true; reservationId: string; credits: CreditsState } | { ok: false; credits: CreditsState | null; error: string; code?: string }> {
  try {
    const res = await fetch("/api/credits/reserve", { method: "POST", credentials: "same-origin" });
    const data = (await res.json().catch(() => null)) as { credits?: CreditsState; reservationId?: string; error?: string; code?: string } | null;
    if (!res.ok) {
      return { ok: false, credits: data?.credits ?? null, error: data?.error || "Could not reserve a free generation.", code: data?.code };
    }
    if (!data?.reservationId || !data.credits) return { ok: false, credits: data?.credits ?? null, error: "Could not reserve a free generation." };
    return { ok: true, reservationId: data.reservationId, credits: data.credits };
  } catch {
    return { ok: false, credits: null, error: "Could not reserve a free generation." };
  }
}

export async function releaseGenerationCredit(reservationId: string): Promise<CreditsState | null> {
  try {
    const res = await fetch("/api/credits/release", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reservationId }),
    });
    const data = (await res.json().catch(() => null)) as { credits?: CreditsState } | null;
    return data?.credits ?? null;
  } catch {
    return null;
  }
}

export async function commitGenerationCredit(reservationId: string): Promise<CreditsState | null> {
  try {
    const res = await fetch("/api/credits/commit", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reservationId }),
    });
    const data = (await res.json().catch(() => null)) as { credits?: CreditsState } | null;
    return data?.credits ?? null;
  } catch {
    return null;
  }
}

export function dispatchCreditsUpdate(credits: CreditsState | null) {
  if (typeof window === "undefined" || !credits) return;
  window.dispatchEvent(new CustomEvent("captionstudio:credits", { detail: credits }));
}
