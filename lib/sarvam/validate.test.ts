import { describe, expect, it } from "vitest";
import { validateTranscribeForm } from "./validate";

function makeForm(overrides: Record<string, unknown> = {}): FormData {
  const form = new FormData();
  const file = new File([new Uint8Array([1, 2, 3])], "chunk.wav", { type: "audio/wav" });
  form.set("file", (overrides.file as File) ?? file);
  form.set("chunkIndex", String(overrides.chunkIndex ?? 0));
  form.set("startSec", String(overrides.startSec ?? 0));
  form.set("language_code", String(overrides.language_code ?? "te-IN"));
  form.set("mode", String(overrides.mode ?? "transcribe"));
  if (overrides.keyterms !== undefined) form.set("keyterms", String(overrides.keyterms));
  return form;
}

describe("validateTranscribeForm", () => {
  it("accepts a valid request", () => {
    const result = validateTranscribeForm(makeForm());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.mode).toBe("transcribe");
      expect(result.value.languageCode).toBe("te-IN");
      expect(result.value.chunkIndex).toBe(0);
    }
  });

  it("rejects missing file and invalid mode/language", () => {
    const missing = validateTranscribeForm(new FormData());
    expect(missing.ok).toBe(false);

    const badMode = validateTranscribeForm(makeForm({ mode: "bad" }));
    expect(badMode.ok).toBe(false);

    const badLang = validateTranscribeForm(makeForm({ language_code: "xx-XX" }));
    expect(badLang.ok).toBe(false);
  });

  it("rejects oversized or non-wav files", () => {
    const big = new File([new Uint8Array(1_000_001)], "big.wav", { type: "audio/wav" });
    expect(validateTranscribeForm(makeForm({ file: big })).ok).toBe(false);

    const txt = new File(["hi"], "note.txt", { type: "text/plain" });
    expect(validateTranscribeForm(makeForm({ file: txt })).ok).toBe(false);
  });

  it("parses and validates keyterms", () => {
    const ok = validateTranscribeForm(makeForm({ keyterms: JSON.stringify(["Sarvam", "New Delhi"]) }));
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.value.keyterms).toEqual(["Sarvam", "New Delhi"]);

    const tooMany = validateTranscribeForm(
      makeForm({ keyterms: JSON.stringify(Array.from({ length: 51 }, (_, i) => `k${i}`)) }),
    );
    expect(tooMany.ok).toBe(false);

    const badJson = validateTranscribeForm(makeForm({ keyterms: "not-json" }));
    expect(badJson.ok).toBe(false);
  });
});
