import { fail } from './http';

// Minimal in-memory, per-IP fixed-window rate limiter.
//
// On Vercel, requests are spread over however many function instances are
// warm, and each instance keeps its own counts, so this is best-effort: it
// slows down a single client hammering one instance, but it is not a hard
// limit. For a strict limit, move the counts to a shared store such as
// Upstash Redis, or add a Vercel Firewall rate-limit rule.

type Entry = { count: number; resetAt: number };

const clientIp = (req: Request) => {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.headers.get('x-real-ip') || 'unknown';
};

export function rateLimit({
  windowMs = 15 * 60 * 1000,
  max = 20,
  message = 'Too many requests, please try again later.',
}: { windowMs?: number; max?: number; message?: string } = {}) {
  const hits = new Map<string, Entry>();
  let nextSweep = Date.now() + windowMs;

  // Returns a 429 response when the client is over the limit, otherwise null.
  return (req: Request): Response | null => {
    const now = Date.now();

    // Drop expired entries now and then so the map doesn't grow unbounded
    if (now >= nextSweep) {
      for (const [key, entry] of hits) if (entry.resetAt <= now) hits.delete(key);
      nextSweep = now + windowMs;
    }

    const key = clientIp(req);
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }

    entry.count += 1;
    if (entry.count > max) {
      return fail(429, message, { 'Retry-After': String(Math.ceil((entry.resetAt - now) / 1000)) });
    }
    return null;
  };
}
