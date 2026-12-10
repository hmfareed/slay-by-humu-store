import { Redis } from '@upstash/redis';

// The app's Upstash Redis client, shared by everything that needs Redis.
//
// Reads UPSTASH_REDIS_REST_URL/TOKEN, or the KV_REST_API_URL/TOKEN names that
// Vercel's Upstash integration sets. Returns null when neither is configured
// (local development without Redis, tests), so callers can fall back.

let client: Redis | null | undefined;

export const getRedis = (): Redis | null => {
  if (client === undefined) {
    const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
    client = url && token ? new Redis({ url, token }) : null;
  }
  return client;
};

// For tests: forget the client so environment changes take effect
export const resetRedis = () => {
  client = undefined;
};
