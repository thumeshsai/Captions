/**
 * Rate limiter for API routes.
 *
 * Production/shared mode: uses Upstash Redis REST when configured.
 * Required env vars (do not hardcode): UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN
 *
 * Fallback: in-memory fixed window (best-effort only; NOT shared across instances).
 */

type RateLimitResult = {
  ok: boolean;
  remaining: number;
  resetMs: number;
};

type Limiter = {
  check(key: string): Promise<RateLimitResult>;
};

type Bucket = { count: number; resetAt: number };

function createMemoryLimiter(opts: { limit: number; windowMs: number }): Limiter {
  const buckets = new Map<string, Bucket>();
  let lastSweep = 0;
  return {
    async check(key: string): Promise<RateLimitResult> {
      const now = Date.now();
      if (now - lastSweep > opts.windowMs) {
        lastSweep = now;
        for (const [k, b] of buckets) {
          if (b.resetAt <= now) buckets.delete(k);
        }
      }
      const existing = buckets.get(key);
      if (!existing || existing.resetAt <= now) {
        const resetAt = now + opts.windowMs;
        buckets.set(key, { count: 1, resetAt });
        return { ok: true, remaining: opts.limit - 1, resetMs: opts.windowMs };
      }
      if (existing.count >= opts.limit) {
        return { ok: false, remaining: 0, resetMs: Math.max(0, existing.resetAt - now) };
      }
      existing.count += 1;
      return { ok: true, remaining: Math.max(0, opts.limit - existing.count), resetMs: Math.max(0, existing.resetAt - now) };
    },
  };
}

function createUpstashLimiter(opts: { limit: number; windowMs: number }): Limiter | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;

  return {
    async check(key: string): Promise<RateLimitResult> {
      // Fixed window counter: INCR + PTTL, set expiry when new window.
      const redisKey = `rl:${key}`;
      const res = await fetch(`${url}/pipeline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          ["INCR", redisKey],
          ["PTTL", redisKey],
        ]),
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error(`Upstash rate limit request failed (${res.status})`);
      }
      const data = (await res.json()) as Array<{ result?: unknown; error?: string }>;
      const count = Number(data?.[0]?.result);
      let pttl = Number(data?.[1]?.result);
      if (!Number.isFinite(count)) throw new Error("Invalid Upstash INCR result");

      if (count === 1 || !Number.isFinite(pttl) || pttl < 0) {
        await fetch(`${url}/pipeline`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify([["PEXPIRE", redisKey, opts.windowMs]]),
          cache: "no-store",
        }).catch(() => undefined);
        pttl = opts.windowMs;
      }

      const remaining = Math.max(0, opts.limit - count);
      const resetMs = Math.max(0, pttl);
      return { ok: count <= opts.limit, remaining, resetMs };
    },
  };
}

export function createRateLimiter(opts: { limit: number; windowMs: number }): Limiter {
  const upstash = createUpstashLimiter(opts);
  if (upstash) return upstash;

  if (process.env.NODE_ENV === "production") {
    console.warn("[rate-limit] UPSTASH_REDIS_REST_URL/TOKEN not configured; using in-memory fallback (not shared across instances).");
  }
  return createMemoryLimiter(opts);
}

export type { RateLimitResult };
