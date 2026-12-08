import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

export const RATE_LIMIT_MAX = 20;
export const RATE_LIMIT_WINDOW_MS = 60_000;

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetMs: number;
  backend: 'upstash' | 'memory';
}

const memoryBuckets = new Map<string, number[]>();
let cachedUpstashLimiter: Ratelimit | null = null;

export function isUpstashConfigured(): boolean {
  return Boolean(
    process.env.UPSTASH_REDIS_REST_URL?.trim() && process.env.UPSTASH_REDIS_REST_TOKEN?.trim(),
  );
}

function getUpstashLimiter(): Ratelimit | null {
  if (!isUpstashConfigured()) {
    return null;
  }
  if (!cachedUpstashLimiter) {
    const redis = Redis.fromEnv();
    cachedUpstashLimiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(RATE_LIMIT_MAX, '60 s'),
      prefix: 'briefready:rl',
    });
  }
  return cachedUpstashLimiter;
}

function checkInMemoryRateLimit(identifier: string, now = Date.now()): RateLimitResult {
  const windowStart = now - RATE_LIMIT_WINDOW_MS;

  // Bounded map cleanup if many distinct IPs hit memory limiter
  if (memoryBuckets.size > 2000) {
    for (const [key, stamps] of memoryBuckets.entries()) {
      const fresh = stamps.filter((t) => t > windowStart);
      if (fresh.length === 0) {
        memoryBuckets.delete(key);
      } else {
        memoryBuckets.set(key, fresh);
      }
    }
  }

  const existing = (memoryBuckets.get(identifier) ?? []).filter((t) => t > windowStart);
  if (existing.length >= RATE_LIMIT_MAX) {
    const oldest = existing[0] ?? now;
    return {
      allowed: false,
      limit: RATE_LIMIT_MAX,
      remaining: 0,
      resetMs: Math.max(1000, oldest + RATE_LIMIT_WINDOW_MS - now),
      backend: 'memory',
    };
  }

  existing.push(now);
  memoryBuckets.set(identifier, existing);

  const oldest = existing[0] ?? now;
  return {
    allowed: true,
    limit: RATE_LIMIT_MAX,
    remaining: Math.max(0, RATE_LIMIT_MAX - existing.length),
    resetMs: Math.max(1000, oldest + RATE_LIMIT_WINDOW_MS - now),
    backend: 'memory',
  };
}

export function resetInMemoryRateLimit(): void {
  memoryBuckets.clear();
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) {
      return first;
    }
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) {
    return realIp;
  }
  return '127.0.0.1';
}

/**
 * Checks 20 req/min/IP sliding window using Upstash Redis in production
 * and an automatic in-memory fallback when Upstash env vars are absent.
 */
export async function checkRateLimit(identifier: string): Promise<RateLimitResult> {
  const upstash = getUpstashLimiter();
  if (!upstash) {
    return checkInMemoryRateLimit(identifier);
  }

  try {
    const res = await upstash.limit(identifier);
    return {
      allowed: res.success,
      limit: res.limit,
      remaining: res.remaining,
      resetMs: Math.max(1000, res.reset - Date.now()),
      backend: 'upstash',
    };
  } catch (err) {
    console.warn('[briefready] Upstash rate limit check failed; falling back to memory limiter', {
      errorName: err instanceof Error ? err.name : 'UnknownError',
    });
    return checkInMemoryRateLimit(identifier);
  }
}
