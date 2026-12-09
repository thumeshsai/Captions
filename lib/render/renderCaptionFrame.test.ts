import { describe, expect, it } from "vitest";
import { computeAnimation, isIndicText, measureCaptionLayout, segmentWords } from "./renderCaptionFrame";

function makeCtx() {
  // Minimal 2D context mock for layout measurement.
  const ctx = {
    font: "",
    save() {},
    restore() {},
    measureText(text: string) {
      // crude but deterministic: 10px per char at 100px font, scaled by font size parsed
      const font = (this as { font: string }).font;
      const m = /([0-9.]+)px/.exec(font);
      const size = m ? Number(m[1]) : 16;
      return { width: text.length * (size * 0.6) };
    },
  } as unknown as CanvasRenderingContext2D;
  return ctx;
}

describe("renderCaptionFrame helpers", () => {
  it("detects Indic text", () => {
    expect(isIndicText("నమస్కారం")).toBe(true);
    expect(isIndicText("hello")).toBe(false);
  });

  it("segments words with fallback", () => {
    expect(segmentWords("hello world")).toEqual(["hello", "world"]);
    const telugu = segmentWords("నమస్కారం ఎలా ఉన్నారు");
    expect(telugu.length).toBeGreaterThanOrEqual(2);
  });

  it("wraps lines to max width and centers via layout", () => {
    const ctx = makeCtx();
    const layout = measureCaptionLayout(ctx, "one two three four five six seven eight", {
      fontSize: 24,
      position: "bottom",
      fontFamily: "sans-serif",
      captionStyleId: "pure-white",
      highlightColor: "#fff",
      wordHighlight: true,
      animation: "none",
    }, 400, 300);
    expect(layout.lines.length).toBeGreaterThan(1);
    for (const line of layout.lines) {
      expect(line.total).toBeLessThanOrEqual(400 * 0.84 + 1);
    }
  });

  it("uses bottom/top/middle anchor positions like preview", () => {
    const ctx = makeCtx();
    const base = {
      fontSize: 24,
      fontFamily: "sans-serif",
      captionStyleId: "pure-white",
      highlightColor: "#fff",
      wordHighlight: true,
      animation: "none",
    } as const;
    const bottom = measureCaptionLayout(ctx, "hello world", { ...base, position: "bottom" }, 800, 450);
    const top = measureCaptionLayout(ctx, "hello world", { ...base, position: "top" }, 800, 450);
    const middle = measureCaptionLayout(ctx, "hello world", { ...base, position: "middle" }, 800, 450);
    expect(top.anchorY).toBeLessThan(middle.anchorY);
    expect(middle.anchorY).toBeLessThan(bottom.anchorY);
    // bottom 7% from bottom => anchor near bottom
    expect(bottom.anchorY).toBeGreaterThan(450 * 0.7);
    // top 7% from top
    expect(top.anchorY).toBeLessThan(450 * 0.3);
  });

  it("uses 56% middle anchor for hormozi/mrbeast presets", () => {
    const ctx = makeCtx();
    const hormozi = measureCaptionLayout(ctx, "HELLO WORLD", {
      fontSize: 30,
      position: "middle",
      fontFamily: "sans-serif",
      captionStyleId: "foil-editorial", // hormozi mode
      highlightColor: "#fff",
      wordHighlight: true,
      animation: "pop-in",
    }, 800, 450);
    const normal = measureCaptionLayout(ctx, "hello world", {
      fontSize: 30,
      position: "middle",
      fontFamily: "sans-serif",
      captionStyleId: "pure-white",
      highlightColor: "#fff",
      wordHighlight: true,
      animation: "none",
    }, 800, 450);
    expect(hormozi.anchorY).toBeGreaterThan(normal.anchorY);
  });

  it("computes basic animations", () => {
    expect(computeAnimation("fade", 0).alpha).toBe(0);
    expect(computeAnimation("fade", 0.25).alpha).toBe(1);
    expect(computeAnimation("pop-in", 0.1).scale).toBeGreaterThan(0.8);
    expect(computeAnimation("none", 1).alpha).toBe(1);
  });
});
