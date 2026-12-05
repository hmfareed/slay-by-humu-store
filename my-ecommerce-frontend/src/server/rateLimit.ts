import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { fail } from './http';

// Per-IP fixed-window rate limits.
//
// With Upstash Redis configured (UPSTASH_REDIS_REST_URL/TOKEN, or the
// KV_REST_API_URL/TOKEN that Vercel's Upstash integration sets), the counts
// are shared by every Vercel function instance, so a limit is a real limit.
//
// Without it (local development, tests), each instance counts on its own in
// memory, which only slows a client down.
//
// If Redis can't be reached, requests are allowed rather than blocked: a
// broken rate limiter must never stop customers logging in or paying.

export type Limiter = (req: Request) => Promise<Response | null>;

type Options = {
  /** Identifies the limit in Redis; limiters with the same name share counts. */
  name: string;
  windowMs: number;
  max: number;
  message?: string;
};

const clientIp = (req: Request) => {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.headers.get('x-real-ip') || 'unknown';
};

const tooMany = (message: string, resetAt: number) =>
  fail(429, message, { 'Retry-After': String(Math.max(1, Math.ceil((resetAt - Date.now()) / 1000))) });

let redis: Redis | null | undefined;
const getRedis = () => {
  if (redis === undefined) {
    const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
    redis = url && token ? new Redis({ url, token }) : null;
  }
  return redis;
};

// For tests: forget the Redis client so environment changes take effect
export const resetRateLimitBackend = () => {
  redis = undefined;
};

function memoryLimiter({ windowMs, max }: Options) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  let nextSweep = Date.now() + windowMs;

  return (key: string) => {
    const now = Date.now();
    // Drop expired entries now and then so the map doesn't grow unbounded
    if (now >= nextSweep) {
      for (const [k, entry] of hits) if (entry.resetAt <= now) hits.delete(k);
      nextSweep = now + windowMs;
    }
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    return { success: entry.count <= max, reset: entry.resetAt };
  };
}

export function rateLimit(options: Options): Limiter {
  const { name, windowMs, max, message = 'Too many requests, please try again later.' } = options;
  const memory = memoryLimiter(options);
  let shared: { redis: Redis; limiter: Ratelimit } | null = null;

  const sharedLimiter = () => {
    const client = getRedis();
    if (!client) return null;
    if (shared?.redis !== client) {
      shared = {
        redis: client,
        limiter: new Ratelimit({
          redis: client,
          limiter: Ratelimit.fixedWindow(max, `${windowMs} ms`),
          prefix: `sbh:ratelimit:${name}`,
          // Give up on Redis quickly and let the request through
          timeout: 1500,
        }),
      };
    }
    return shared.limiter;
  };

  // Returns a 429 response when the client is over the limit, otherwise null.
  return async (req) => {
    const key = clientIp(req);
    const limiter = sharedLimiter();
    if (limiter) {
      try {
        const { success, reset } = await limiter.limit(key);
        return success ? null : tooMany(message, reset);
      } catch (error) {
        console.error(`Rate limit check failed (${name}); allowing the request:`, error);
        return null;
      }
    }
    const { success, reset } = memory(key);
    return success ? null : tooMany(message, reset);
  };
}
