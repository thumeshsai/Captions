import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { SarvamApiError } from "@/lib/sarvam/types";
import { hasValidReservation } from "@/lib/server/creditsStore";
import { createRateLimiter } from "@/lib/security/rateLimit";
import { transcribeChunk } from "@/lib/sarvam/client";
import { validateTranscribeForm } from "@/lib/sarvam/validate";

export const runtime = "nodejs";
export const maxDuration = 60;

// Shared limiter when UPSTASH_REDIS_REST_URL/TOKEN are configured; in-memory fallback otherwise.
const limiter = createRateLimiter({ limit: 30, windowMs: 60_000 });

function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

function errorResponse(message: string, status: number, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) {
    return errorResponse("Authentication required.", 401, { code: "AUTH_REQUIRED" });
  }

  const ip = clientIp(request);
  try {
    const rate = await limiter.check(ip);
    if (!rate.ok) {
      const retryAfterSec = Math.max(1, Math.ceil(rate.resetMs / 1000));
      return NextResponse.json(
        { error: "Too many transcription requests. Please wait and retry." },
        {
          status: 429,
          headers: { "Retry-After": String(retryAfterSec) },
        },
      );
    }
  } catch (error) {
    // Fail closed to avoid bypassing abuse protection when the limiter backend is unavailable.
    console.error("[transcribe] rate limiter error", error);
    return errorResponse("Transcription is temporarily unavailable. Please try again.", 503, { code: "RATE_LIMIT_UNAVAILABLE" });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return errorResponse("Invalid multipart form data.", 400);
  }

  const projectType = form.get("projectType");
  if (projectType === "sample") {
    return errorResponse("Sample projects cannot use AI transcription.", 403, { code: "SAMPLE_PROJECT_NO_AI" });
  }

  const reservationId = String(form.get("generationId") ?? form.get("reservationId") ?? "").trim();
  if (!reservationId) {
    return errorResponse("A free caption generation credit is required before starting transcription.", 403, { code: "CREDIT_RESERVATION_REQUIRED", credits: null });
  }
  const allowed = await hasValidReservation(userId, reservationId);
  if (!allowed) {
    return errorResponse("This caption generation is not authorized or has expired. Please start generation again.", 403, { code: "CREDIT_RESERVATION_INVALID" });
  }

  const validated = validateTranscribeForm(form);
  if (!validated.ok) {
    return errorResponse(validated.error, validated.status);
  }

  try {
    const result = await transcribeChunk({
      file: validated.value.file,
      chunkIndex: validated.value.chunkIndex,
      startSec: validated.value.startSec,
      languageCode: validated.value.languageCode,
      mode: validated.value.mode,
      keyterms: validated.value.keyterms,
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof SarvamApiError) {
      const status = error.status === 401 ? 401 : error.status;
      // Map 403 to 401-style auth message for the client, but keep accurate status semantics.
      const clientStatus = status === 403 ? 401 : status >= 400 && status < 600 ? status : 502;
      return errorResponse(error.message, clientStatus, {
        code: error.code,
      });
    }

    return errorResponse("Unexpected error while transcribing audio.", 500);
  }
}
