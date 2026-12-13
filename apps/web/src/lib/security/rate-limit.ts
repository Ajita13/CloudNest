export interface RateLimitConfig {
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSeconds: number;
}

interface BucketState {
  timestamps: number[];
}

const buckets = new Map<string, BucketState>();
const MAX_BUCKETS = 5000;

/**
 * Sliding-window in-memory rate limiter suitable for Edge Middleware and Node API routes.
 */
export function checkRateLimit(
  key: string,
  config: RateLimitConfig,
  nowMs: number = Date.now(),
): RateLimitResult {
  if (buckets.size > MAX_BUCKETS) {
    const oldestCutoff = nowMs - config.windowMs;
    for (const [k, state] of buckets.entries()) {
      const latest = state.timestamps[state.timestamps.length - 1] ?? 0;
      if (latest < oldestCutoff) {
        buckets.delete(k);
      }
    }
  }

  const windowStart = nowMs - config.windowMs;
  const current = buckets.get(key) ?? { timestamps: [] };
  const valid = current.timestamps.filter((ts) => ts > windowStart);

  if (valid.length >= config.limit) {
    const oldestInWindow = valid[0] ?? nowMs;
    const resetAtMs = oldestInWindow + config.windowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000));
    buckets.set(key, { timestamps: valid });
    return {
      allowed: false,
      limit: config.limit,
      remaining: 0,
      resetAtMs,
      retryAfterSeconds,
    };
  }

  valid.push(nowMs);
  buckets.set(key, { timestamps: valid });

  const oldestInWindow = valid[0] ?? nowMs;
  return {
    allowed: true,
    limit: config.limit,
    remaining: Math.max(0, config.limit - valid.length),
    resetAtMs: oldestInWindow + config.windowMs,
    retryAfterSeconds: 0,
  };
}

/** Resolves per-route rate limit budgets for CloudNest API routes. */
export function getApiRateLimitConfig(pathname: string): RateLimitConfig {
  if (pathname.startsWith('/api/auth/session')) {
    return { limit: 20, windowMs: 60_000 };
  }
  if (pathname.includes('/deployments/') && pathname.endsWith('/assist')) {
    return { limit: 15, windowMs: 60 * 60_000 };
  }
  if (pathname.startsWith('/api/deploy')) {
    return { limit: 15, windowMs: 60_000 };
  }
  if (pathname.startsWith('/api/billing/')) {
    return { limit: 20, windowMs: 60_000 };
  }
  if (pathname.startsWith('/api/account')) {
    return { limit: 10, windowMs: 60_000 };
  }
  if (pathname.includes('/files/upload')) {
    return { limit: 40, windowMs: 60_000 };
  }
  if (pathname.startsWith('/api/track')) {
    return { limit: 240, windowMs: 60_000 };
  }
  if (pathname === '/api/forms/submit') {
    return { limit: 15, windowMs: 60_000 };
  }
  return { limit: 120, windowMs: 60_000 };
}

export function buildRateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    'X-RateLimit-Limit': String(result.limit),
    'X-RateLimit-Remaining': String(result.remaining),
    'X-RateLimit-Reset': String(Math.ceil(result.resetAtMs / 1000)),
  };
  if (!result.allowed) {
    headers['Retry-After'] = String(result.retryAfterSeconds);
  }
  return headers;
}
