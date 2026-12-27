import { describe, expect, it } from "vitest";
import { getEffectProgress, getPunchZoomScale, getTitleVisibility, getZoomScale, isEffectActive } from "./render";
import type { TitleEffect, VideoEffect, ZoomEffect } from "./types";

describe("effects timing", () => {
  it("detects active window using [start, start+duration)", () => {
    const effect = { start: 1, duration: 2 };
    expect(isEffectActive(0.99, effect)).toBe(false);
    expect(isEffectActive(1, effect)).toBe(true);
    expect(isEffectActive(2.999, effect)).toBe(true);
    expect(isEffectActive(3, effect)).toBe(false);
  });

  it("computes linear progress clamped to 0..1", () => {
    expect(getEffectProgress(1, 1, 2)).toBe(0);
    expect(getEffectProgress(2, 1, 2)).toBe(0.5);
    expect(getEffectProgress(3, 1, 2)).toBe(1);
    expect(getEffectProgress(10, 1, 2)).toBe(1);
  });

  it("title fades/slides in then out", () => {
    const effect: TitleEffect = { id: "t1", type: "title", start: 0, duration: 2, text: "Hi", color: "#fff" };
    const start = getTitleVisibility(0, effect);
    const mid = getTitleVisibility(1, effect);
    const end = getTitleVisibility(1.99, effect);
    const after = getTitleVisibility(2, effect);

    expect(start.visible).toBe(true);
    expect(start.alpha).toBe(0);
    expect(mid.alpha).toBeGreaterThan(0.9);
    expect(mid.slidePx).toBeCloseTo(0, 1);
    expect(end.alpha).toBeGreaterThan(0);
    expect(end.alpha).toBeLessThan(0.3);
    expect(end.slidePx).toBeLessThan(0);
    expect(after.visible).toBe(false);
  });
});

describe("zoom easing", () => {
  const zoom: ZoomEffect = { id: "z1", type: "zoom", start: 10, duration: 1.2, scale: 1.12 };

  it("eases from 1 up to peak and back to 1", () => {
    expect(getPunchZoomScale(9.9, zoom)).toBe(1);
    expect(getPunchZoomScale(10, zoom)).toBeCloseTo(1, 5);
    expect(getPunchZoomScale(10.6, zoom)).toBeCloseTo(1.12, 3);
    expect(getPunchZoomScale(11.2, zoom)).toBeCloseTo(1, 2);
    expect(getPunchZoomScale(11.21, zoom)).toBe(1);
  });

  it("uses max zoom among active zoom effects", () => {
    const effects: VideoEffect[] = [
      zoom,
      { id: "z2", type: "zoom", start: 10.3, duration: 0.6, scale: 1.2 },
    ];
    expect(getZoomScale(10.1, effects)).toBeGreaterThan(1);
    expect(getZoomScale(10.6, effects)).toBeCloseTo(1.2, 3);
  });
});
