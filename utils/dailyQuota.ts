import { Redis } from '@upstash/redis';

import { MemoryCache } from '@/utils/memoryCache';

// Per-user, per-UTC-day usage counter for the free AI tier. Upstash Redis
// when configured (survives restarts, so a free user can't reset their
// count by waiting for a Render spin-down), else an in-memory fallback -
// same pattern and tradeoff as utils/sharedCache.ts.
//
// Not a security boundary on its own: an id is client-supplied, so a
// determined abuser can rotate ids. The per-IP RateLimiter on each route
// still caps raw request volume; this only meters ordinary users.

const KEY_TTL_SECONDS = 2 * 24 * 60 * 60;

export interface DailyQuota {
  getUsage(userKey: string, now?: number): Promise<number>;
  increment(userKey: string, now?: number): Promise<number>;
}

export function utcDayStamp(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

function quotaKey(userKey: string, now: number): string {
  return `quota:${utcDayStamp(now)}:${userKey}`;
}

class InMemoryDailyQuota implements DailyQuota {
  private readonly counts = new MemoryCache<number>(KEY_TTL_SECONDS * 1000, 20000);

  async getUsage(userKey: string, now: number = Date.now()): Promise<number> {
    return this.counts.get(quotaKey(userKey, now), now) ?? 0;
  }

  async increment(userKey: string, now: number = Date.now()): Promise<number> {
    const key = quotaKey(userKey, now);
    const next = (this.counts.get(key, now) ?? 0) + 1;
    this.counts.set(key, next, now);
    return next;
  }
}

// Errors degrade to "0 used" rather than blocking - a Redis outage
// shouldn't lock every free user out of the feature.
class UpstashDailyQuota implements DailyQuota {
  constructor(private readonly redis: Redis) {}

  async getUsage(userKey: string, now: number = Date.now()): Promise<number> {
    try {
      const value = await this.redis.get<number>(quotaKey(userKey, now));
      return Number(value ?? 0) || 0;
    } catch (error) {
      console.error('Upstash quota read failed, treating as 0 used:', error);
      return 0;
    }
  }

  async increment(userKey: string, now: number = Date.now()): Promise<number> {
    const key = quotaKey(userKey, now);
    try {
      const next = await this.redis.incr(key);
      if (next === 1) {
        await this.redis.expire(key, KEY_TTL_SECONDS);
      }
      return next;
    } catch (error) {
      console.error('Upstash quota increment failed:', error);
      return 0;
    }
  }
}

export function createDailyQuota(): DailyQuota {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    return new UpstashDailyQuota(new Redis({ url, token }));
  }
  return new InMemoryDailyQuota();
}
