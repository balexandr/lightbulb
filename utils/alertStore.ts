import { Redis } from '@upstash/redis';

import { Region } from '@/constants/newsConfig';

// Who gets the morning alert: a phone's alert id and its city, nothing
// else. Unlike the caches, this must survive a restart, so without Upstash
// the feature is simply off.
const SUBSCRIBERS_KEY = 'alerts:subscribers';
// The app re-registers as it's used, so an entry this old is a phone that
// deleted the app or stopped opening it.
const EXPIRES_MS = 60 * 24 * 60 * 60 * 1000;
const MAX_SUBSCRIBERS = 20_000;
const ALERTED_TTL_SECONDS = 14 * 24 * 60 * 60;

export interface AlertStore {
  // False when full.
  subscribe(token: string, region: Region): Promise<boolean>;
  unsubscribe(tokens: string[]): Promise<void>;
  // Tokens by city. Drops expired ones as it goes.
  subscribers(now?: number): Promise<Map<Region, string[]>>;
  // True for exactly one caller per city per day.
  claimDay(region: Region, date: string): Promise<boolean>;
  releaseDay(region: Region, date: string): Promise<void>;
  // Stories already sent to a city, so one never goes out twice.
  alerted(region: Region): Promise<string[]>;
  markAlerted(region: Region, url: string): Promise<void>;
}

export function getAlertStore(): AlertStore | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? createAlertStore(new Redis({ url, token })) : null;
}

export function createAlertStore(redis: Redis): AlertStore {
  const dayKey = (region: Region, date: string) => `alerts:sent:${region}:${date}`;
  const alertedKey = (region: Region) => `alerts:stories:${region}`;

  const store: AlertStore = {
    async subscribe(token, region) {
      const known = await redis.hexists(SUBSCRIBERS_KEY, token);
      if (!known && (await redis.hlen(SUBSCRIBERS_KEY)) >= MAX_SUBSCRIBERS) return false;
      await redis.hset(SUBSCRIBERS_KEY, { [token]: `${region}|${Date.now()}` });
      return true;
    },
    async unsubscribe(tokens) {
      if (tokens.length > 0) await redis.hdel(SUBSCRIBERS_KEY, ...tokens);
    },
    async subscribers(now = Date.now()) {
      const all = (await redis.hgetall<Record<string, string>>(SUBSCRIBERS_KEY)) ?? {};
      const byRegion = new Map<Region, string[]>();
      const expired: string[] = [];
      for (const [token, value] of Object.entries(all)) {
        const [region, savedAt] = String(value).split('|');
        if (now - Number(savedAt) > EXPIRES_MS) {
          expired.push(token);
          continue;
        }
        byRegion.set(region as Region, [...(byRegion.get(region as Region) ?? []), token]);
      }
      await store.unsubscribe(expired);
      return byRegion;
    },
    async claimDay(region, date) {
      return (await redis.set(dayKey(region, date), '1', { nx: true, ex: 2 * 24 * 60 * 60 })) === 'OK';
    },
    async releaseDay(region, date) {
      await redis.del(dayKey(region, date));
    },
    async alerted(region) {
      return (await redis.lrange(alertedKey(region), 0, -1)) ?? [];
    },
    async markAlerted(region, url) {
      await redis.lpush(alertedKey(region), url);
      await redis.ltrim(alertedKey(region), 0, 19);
      await redis.expire(alertedKey(region), ALERTED_TTL_SECONDS);
    },
  };
  return store;
}

export function isAlertToken(value: unknown): value is string {
  return typeof value === 'string' && /^Expo(?:nent)?PushToken\[[\w-]{10,64}\]$/.test(value);
}

// The shared secret that lets the scheduler (and nobody else) trigger a
// send. Unset means the whole feature is off.
export function alertSecret(): string | null {
  return process.env.ALERT_CRON_SECRET || null;
}

// Somewhere to keep sign-ups, and the secret that sends: both, or no alerts.
export function alertsAvailable(): boolean {
  return !!process.env.UPSTASH_REDIS_REST_URL && !!process.env.UPSTASH_REDIS_REST_TOKEN && !!alertSecret();
}
