// Fixed-window rate limiter keyed by user id (or IP).
//
// This is in-process memory: correct for a single server or for local/Docker
// runs. On Vercel each serverless instance keeps its own counters, so limits
// are per-instance — good enough to stop accidental loops and casual abuse.
// For strict global limits swap the Map for Redis (e.g. Upstash) behind the
// same `check` signature.

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number; // epoch ms
}

export function createRateLimiter(limit: number, windowMs: number) {
  const buckets = new Map<string, { count: number; resetAt: number }>();

  function check(key: string, now = Date.now()): RateLimitResult {
    let bucket = buckets.get(key);
    if (!bucket || now >= bucket.resetAt) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }
    bucket.count += 1;

    // Opportunistic cleanup so the map can't grow without bound.
    if (buckets.size > 10_000) {
      for (const [k, b] of buckets) if (now >= b.resetAt) buckets.delete(k);
    }

    return {
      allowed: bucket.count <= limit,
      remaining: Math.max(0, limit - bucket.count),
      resetAt: bucket.resetAt,
    };
  }

  return { check };
}

export function rateLimitHeaders(r: RateLimitResult): Record<string, string> {
  return {
    "X-RateLimit-Remaining": String(r.remaining),
    "Retry-After": String(Math.max(0, Math.ceil((r.resetAt - Date.now()) / 1000))),
  };
}
