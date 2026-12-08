import type { ApiResponseLike } from './http.js';

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSec: number;
}

interface BucketEntry {
  timestamps: number[];
}

const buckets = new Map<string, BucketEntry>();

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  nowMs: number = Date.now(),
): RateLimitResult {
  const cutoff = nowMs - windowMs;
  const entry = buckets.get(key) ?? { timestamps: [] };
  const valid = entry.timestamps.filter((t) => t > cutoff);

  if (valid.length >= limit) {
    const oldest = valid[0] ?? nowMs;
    const resetAtMs = oldest + windowMs;
    const retryAfterSec = Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000));
    buckets.set(key, { timestamps: valid });
    return {
      allowed: false,
      limit,
      remaining: 0,
      resetAtMs,
      retryAfterSec,
    };
  }

  valid.push(nowMs);
  buckets.set(key, { timestamps: valid });

  const oldest = valid[0] ?? nowMs;
  return {
    allowed: true,
    limit,
    remaining: Math.max(0, limit - valid.length),
    resetAtMs: oldest + windowMs,
    retryAfterSec: 0,
  };
}

export function applyRateLimitHeaders(res: ApiResponseLike, result: RateLimitResult): void {
  res.setHeader?.('X-RateLimit-Limit', String(result.limit));
  res.setHeader?.('X-RateLimit-Remaining', String(result.remaining));
  res.setHeader?.('X-RateLimit-Reset', String(Math.ceil(result.resetAtMs / 1000)));
  if (!result.allowed) {
    res.setHeader?.('Retry-After', String(result.retryAfterSec));
  }
}

export function resetRateLimitsForTests(): void {
  buckets.clear();
}
