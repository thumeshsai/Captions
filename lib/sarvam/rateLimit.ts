type Bucket = {
  count: number;
  resetAt: number;
};

export type RateLimitResult = {
  ok: boolean;
  remaining: number;
  resetAt: number;
};

const MAX_BUCKETS = 1000;

export function createRateLimiter(options?: { limit?: number; windowMs?: number }) {
  const limit = options?.limit ?? 30;
  const windowMs = options?.windowMs ?? 60_000;
  const buckets = new Map<string, Bucket>();

  function prune(now: number): void {
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(key);
    }
  }

  function check(key: string, now = Date.now()): RateLimitResult {
    prune(now);

    const existing = buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      if (buckets.size >= MAX_BUCKETS) {
        const oldest = buckets.keys().next().value;
        if (oldest !== undefined) buckets.delete(oldest);
      }
      const resetAt = now + windowMs;
      buckets.set(key, { count: 1, resetAt });
      return { ok: true, remaining: Math.max(0, limit - 1), resetAt };
    }

    if (existing.count >= limit) {
      return { ok: false, remaining: 0, resetAt: existing.resetAt };
    }

    existing.count += 1;
    buckets.set(key, existing);
    return { ok: true, remaining: Math.max(0, limit - existing.count), resetAt: existing.resetAt };
  }

  function reset(): void {
    buckets.clear();
  }

  return { check, reset, limit, windowMs };
}
