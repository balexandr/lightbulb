import { createDailyQuota, utcDayStamp } from './dailyQuota';

jest.mock('@upstash/redis', () => ({ Redis: jest.fn() }));

describe('dailyQuota (in-memory fallback)', () => {
  const day = Date.parse('2026-12-08T10:00:00Z');

  it('starts at zero and counts up per user', async () => {
    const quota = createDailyQuota();

    expect(await quota.getUsage('u:a', day)).toBe(0);
    expect(await quota.increment('u:a', day)).toBe(1);
    expect(await quota.increment('u:a', day)).toBe(2);
    expect(await quota.getUsage('u:a', day)).toBe(2);
    expect(await quota.getUsage('u:b', day)).toBe(0);
  });

  it('resets at the UTC day boundary', async () => {
    const quota = createDailyQuota();
    await quota.increment('u:a', day);

    const nextDay = Date.parse('2026-12-09T00:00:01Z');
    expect(await quota.getUsage('u:a', nextDay)).toBe(0);
  });

  it('stamps days in UTC', () => {
    expect(utcDayStamp(Date.parse('2026-12-08T23:59:59Z'))).toBe('2026-12-08');
  });
});
