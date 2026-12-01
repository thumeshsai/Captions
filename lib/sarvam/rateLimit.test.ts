import { describe, expect, it } from "vitest";
import { createRateLimiter } from "./rateLimit";

describe("rate limiter", () => {
  it("allows requests up to the limit and then blocks", () => {
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000 });
    expect(limiter.check("ip", 0).ok).toBe(true);
    expect(limiter.check("ip", 10).ok).toBe(true);
    const blocked = limiter.check("ip", 20);
    expect(blocked.ok).toBe(false);
    expect(blocked.resetAt).toBe(1000);
  });

  it("resets expired buckets", () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000 });
    expect(limiter.check("ip", 0).ok).toBe(true);
    expect(limiter.check("ip", 500).ok).toBe(false);
    expect(limiter.check("ip", 1001).ok).toBe(true);
  });

  it("can be reset explicitly", () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000 });
    expect(limiter.check("ip", 0).ok).toBe(true);
    limiter.reset();
    expect(limiter.check("ip", 1).ok).toBe(true);
  });
});
