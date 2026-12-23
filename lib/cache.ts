import { Redis } from '@upstash/redis';
import crypto from 'node:crypto';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
const MAX_MEMORY_ENTRIES = 250;

let redisClient: Redis | null = null;

function getRedisClient(): Redis | null {
  if (redisClient) return redisClient;
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (url && token) {
    redisClient = new Redis({ url, token });
    return redisClient;
  }
  return null;
}

export function buildCacheKey(prefix: string, payload: unknown): string {
  const hash = crypto
    .createHash('sha256')
    .update(JSON.stringify(payload))
    .digest('hex')
    .slice(0, 24);
  return `e2m:${prefix}:${hash}`;
}

export async function getCachedValue<T>(key: string): Promise<T | null> {
  const redis = getRedisClient();
  if (redis) {
    try {
      const hit = await redis.get<T>(key);
      if (hit !== null && hit !== undefined) return hit;
    } catch (err) {
      console.warn('[Cache] Upstash Redis read error, checking memory fallback:', err);
    }
  }

  const local = memoryCache.get(key);
  if (!local) return null;
  if (Date.now() > local.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  return local.value as T;
}

export async function setCachedValue<T>(key: string, value: T, ttlSeconds = 1800): Promise<void> {
  const redis = getRedisClient();
  if (redis) {
    try {
      await redis.setex(key, ttlSeconds, value);
    } catch (err) {
      console.warn('[Cache] Upstash Redis write error:', err);
    }
  }

  if (memoryCache.size >= MAX_MEMORY_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) memoryCache.delete(oldestKey);
  }
  memoryCache.set(key, {
    value,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
}

export function getCacheBackendName(): 'upstash-redis' | 'in-memory-ttl' {
  return getRedisClient() ? 'upstash-redis' : 'in-memory-ttl';
}

