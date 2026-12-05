import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A stand-in for Upstash's Ratelimit: tests decide what `limit()` returns.
const limitMock = vi.fn();
const constructed: unknown[] = [];
vi.mock('@upstash/ratelimit', () => {
  class Ratelimit {
    static fixedWindow = (max: number, window: string) => ({ max, window });
    constructor(config: unknown) {
      constructed.push(config);
    }
    limit = limitMock;
  }
  return { Ratelimit };
});

const { rateLimit, resetRateLimitBackend } = await import('@/src/server/rateLimit');

const request = (ip: string) => new Request('http://localhost/api/x', { headers: { 'x-forwarded-for': ip } });

beforeEach(() => {
  limitMock.mockReset();
  constructed.length = 0;
});

afterEach(() => {
  vi.unstubAllEnvs();
  resetRateLimitBackend();
});

describe('without Redis (in-memory)', () => {
  it('allows up to the limit per IP, then answers 429 with Retry-After', async () => {
    const limiter = rateLimit({ name: 'mem', windowMs: 60_000, max: 2, message: 'Slow down' });
    expect(await limiter(request('1.1.1.1'))).toBeNull();
    expect(await limiter(request('1.1.1.1'))).toBeNull();
    const blocked = await limiter(request('1.1.1.1'));
    expect(blocked?.status).toBe(429);
    expect(await blocked?.json()).toEqual({ message: 'Slow down' });
    expect(Number(blocked?.headers.get('retry-after'))).toBeGreaterThan(0);
    // Another IP has its own count
    expect(await limiter(request('2.2.2.2'))).toBeNull();
    expect(constructed).toHaveLength(0);
  });

  it('counts the first address in X-Forwarded-For', async () => {
    const limiter = rateLimit({ name: 'xff', windowMs: 60_000, max: 1 });
    expect(await limiter(request('3.3.3.3, 10.0.0.1'))).toBeNull();
    expect((await limiter(request('3.3.3.3, 10.0.0.2')))?.status).toBe(429);
  });
});

describe('with Upstash Redis', () => {
  beforeEach(() => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://example.upstash.io');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'test-token');
    resetRateLimitBackend();
  });

  it('uses a shared fixed window named after the limiter', async () => {
    const limiter = rateLimit({ name: 'login', windowMs: 900_000, max: 20 });
    limitMock.mockResolvedValue({ success: true, reset: Date.now() + 1000 });
    expect(await limiter(request('4.4.4.4'))).toBeNull();
    expect(limitMock).toHaveBeenCalledWith('4.4.4.4');
    expect(constructed[0]).toMatchObject({
      limiter: { max: 20, window: '900000 ms' },
      prefix: 'sbh:ratelimit:login',
    });
  });

  it('answers 429 when Redis says the limit is reached', async () => {
    const limiter = rateLimit({ name: 'login', windowMs: 900_000, max: 20, message: 'Too many login attempts' });
    limitMock.mockResolvedValue({ success: false, reset: Date.now() + 120_000 });
    const res = await limiter(request('5.5.5.5'));
    expect(res?.status).toBe(429);
    expect(Number(res?.headers.get('retry-after'))).toBeGreaterThanOrEqual(119);
  });

  it('lets requests through if Redis fails', async () => {
    const limiter = rateLimit({ name: 'payment', windowMs: 900_000, max: 1 });
    limitMock.mockRejectedValue(new Error('network down'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await limiter(request('6.6.6.6'))).toBeNull();
    expect(await limiter(request('6.6.6.6'))).toBeNull();
  });

  it('also reads the variable names set by the Vercel Upstash integration', async () => {
    vi.unstubAllEnvs();
    vi.stubEnv('KV_REST_API_URL', 'https://example.upstash.io');
    vi.stubEnv('KV_REST_API_TOKEN', 'test-token');
    resetRateLimitBackend();
    const limiter = rateLimit({ name: 'register', windowMs: 3_600_000, max: 10 });
    limitMock.mockResolvedValue({ success: true, reset: Date.now() });
    await limiter(request('7.7.7.7'));
    expect(limitMock).toHaveBeenCalledOnce();
  });
});
