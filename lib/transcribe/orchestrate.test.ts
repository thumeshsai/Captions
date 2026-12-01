import { describe, expect, it } from "vitest";
import { getBackoffMs, isRetryableStatus } from "./orchestrate";

describe("orchestration helpers", () => {
  it("marks 429 and 5xx as retryable", () => {
    expect(isRetryableStatus(429)).toBe(true);
    expect(isRetryableStatus(500)).toBe(true);
    expect(isRetryableStatus(503)).toBe(true);
    expect(isRetryableStatus(400)).toBe(false);
    expect(isRetryableStatus(401)).toBe(false);
  });

  it("uses exponential backoff", () => {
    expect(getBackoffMs(1, 700)).toBe(700);
    expect(getBackoffMs(2, 700)).toBe(1400);
    expect(getBackoffMs(3, 700)).toBe(2800);
  });
});
