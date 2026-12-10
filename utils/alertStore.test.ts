import { createAlertStore, isAlertToken } from './alertStore';

jest.mock('@upstash/redis', () => ({ Redis: jest.fn() }));

const DAY = 24 * 60 * 60 * 1000;
const now = new Date('2026-12-09T12:00:00Z').getTime();

describe('alertStore', () => {
  it('groups phones by city and drops ones unused for 60 days', async () => {
    const redis = {
      hgetall: jest.fn().mockResolvedValue({ a: `phoenix|${now}`, b: `phoenix|${now - 59 * DAY}`, c: `miami|${now}`, old: `miami|${now - 61 * DAY}` }),
      hdel: jest.fn(),
    };
    const subscribers = await createAlertStore(redis as any).subscribers(now);
    expect(Object.fromEntries(subscribers)).toEqual({ phoenix: ['a', 'b'], miami: ['c'] });
    expect(redis.hdel).toHaveBeenCalledWith('alerts:subscribers', 'old');
  });

  it('copes with nobody subscribed', async () => {
    const redis = { hgetall: jest.fn().mockResolvedValue(null), hdel: jest.fn() };
    expect((await createAlertStore(redis as any).subscribers()).size).toBe(0);
    expect(redis.hdel).not.toHaveBeenCalled();
  });

  it('stores only the token and city', async () => {
    const redis = { hexists: jest.fn().mockResolvedValue(0), hlen: jest.fn().mockResolvedValue(3), hset: jest.fn() };
    expect(await createAlertStore(redis as any).subscribe('tok', 'phoenix')).toBe(true);
    expect(redis.hset.mock.calls[0][1].tok).toMatch(/^phoenix\|\d+$/);
  });

  it('refuses new phones when full, but not ones it has', async () => {
    const redis = { hexists: jest.fn().mockResolvedValueOnce(0).mockResolvedValueOnce(1), hlen: jest.fn().mockResolvedValue(20_000), hset: jest.fn() };
    expect(await createAlertStore(redis as any).subscribe('new', 'phoenix')).toBe(false);
    expect(await createAlertStore(redis as any).subscribe('known', 'miami')).toBe(true);
  });

  it('gives a city-day to one caller only', async () => {
    const redis = { set: jest.fn().mockResolvedValueOnce('OK').mockResolvedValueOnce(null) };
    const store = createAlertStore(redis as any);
    expect(await store.claimDay('phoenix', '2026-12-09')).toBe(true);
    expect(await store.claimDay('phoenix', '2026-12-09')).toBe(false);
    expect(redis.set.mock.calls[0][2]).toMatchObject({ nx: true });
  });
});

describe('isAlertToken', () => {
  it('accepts Expo tokens only', () => {
    expect(isAlertToken('ExponentPushToken[abcdefghij_-1234567890]')).toBe(true);
    expect(isAlertToken('ExponentPushToken[x]')).toBe(false);
    expect(isAlertToken('hello')).toBe(false);
    expect(isAlertToken(null)).toBe(false);
  });
});
