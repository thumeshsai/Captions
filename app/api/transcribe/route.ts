import { NextResponse } from "next/server";
import { SarvamApiError } from "@/lib/sarvam/types";
import { createRateLimiter } from "@/lib/sarvam/rateLimit";
import { transcribeChunk } from "@/lib/sarvam/client";
import { validateTranscribeForm } from "@/lib/sarvam/validate";

export const runtime = "nodejs";
export const maxDuration = 60;

// Simple in-memory per-IP limiter. In serverless/multi-instance deployments this is
// best-effort only; production should use a shared store (Redis/KV).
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
  const ip = clientIp(request);
  const rate = limiter.check(ip);
  if (!rate.ok) {
    const retryAfterSec = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
    return NextResponse.json(
      { error: "Too many transcription requests. Please wait and retry." },
      {
        status: 429,
        headers: {
          "Retry-After": String(retryAfterSec),
        },
      },
    );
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
