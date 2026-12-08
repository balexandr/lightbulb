import { getEntitlementStatus, isEntitlementActive, isRevenueCatAppUserId } from './entitlements';

const NOW = Date.parse('2026-12-08T12:00:00Z');
const FUTURE = '2027-01-08T12:00:00Z';
const PAST = '2026-11-08T12:00:00Z';

// Caches are module-level, so each test uses its own user id.
let idCounter = 0;
function rcId(): string {
  return `$RCAnonymousID:test${++idCounter}`;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function subscriber(entitlements: Record<string, unknown>) {
  return { subscriber: { entitlements } };
}

describe('isRevenueCatAppUserId', () => {
  it('accepts RevenueCat anonymous ids and rejects local web ids', () => {
    expect(isRevenueCatAppUserId('$RCAnonymousID:abc')).toBe(true);
    expect(isRevenueCatAppUserId('web:abc')).toBe(false);
  });
});

describe('isEntitlementActive', () => {
  it('treats a missing entitlement as inactive', () => {
    expect(isEntitlementActive(undefined, NOW)).toBe(false);
  });

  it('treats a null expiry as a lifetime purchase', () => {
    expect(isEntitlementActive({ expires_date: null }, NOW)).toBe(true);
  });

  it('compares the expiry against now', () => {
    expect(isEntitlementActive({ expires_date: FUTURE }, NOW)).toBe(true);
    expect(isEntitlementActive({ expires_date: PAST }, NOW)).toBe(false);
  });

  it('keeps access during a billing grace period', () => {
    expect(isEntitlementActive({ expires_date: PAST, grace_period_expires_date: FUTURE }, NOW)).toBe(true);
  });
});

describe('getEntitlementStatus', () => {
  it('never calls RevenueCat for a non-RevenueCat id', async () => {
    const fetchImpl = jest.fn();

    const status = await getEntitlementStatus('web:abc', 'sk_test', 'pro', { fetchImpl, now: NOW });

    expect(status).toBe('free');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('returns pro for an active entitlement and sends the secret key', async () => {
    const id = rcId();
    const fetchImpl = jest.fn().mockResolvedValue(jsonResponse(subscriber({ pro: { expires_date: FUTURE } })));

    const status = await getEntitlementStatus(id, 'sk_test', 'pro', { fetchImpl, now: NOW });

    expect(status).toBe('pro');
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(id)}`);
    expect(init.headers.Authorization).toBe('Bearer sk_test');
  });

  it('only counts the configured entitlement id', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(jsonResponse(subscriber({ other: { expires_date: FUTURE } })));

    expect(await getEntitlementStatus(rcId(), 'sk_test', 'pro', { fetchImpl, now: NOW })).toBe('free');
  });

  it('caches a pro result instead of asking again', async () => {
    const id = rcId();
    const fetchImpl = jest.fn().mockResolvedValue(jsonResponse(subscriber({ pro: { expires_date: null } })));

    await getEntitlementStatus(id, 'sk_test', 'pro', { fetchImpl, now: NOW });
    const second = await getEntitlementStatus(id, 'sk_test', 'pro', { fetchImpl, now: NOW + 60_000 });

    expect(second).toBe('pro');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('caches free briefly, and skipFreeCache forces a fresh lookup after a purchase', async () => {
    const id = rcId();
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse(subscriber({})))
      .mockResolvedValueOnce(jsonResponse(subscriber({ pro: { expires_date: FUTURE } })));

    expect(await getEntitlementStatus(id, 'sk_test', 'pro', { fetchImpl, now: NOW })).toBe('free');
    expect(await getEntitlementStatus(id, 'sk_test', 'pro', { fetchImpl, now: NOW + 1000 })).toBe('free');
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    expect(
      await getEntitlementStatus(id, 'sk_test', 'pro', { fetchImpl, now: NOW + 2000, skipFreeCache: true })
    ).toBe('pro');
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('returns unknown (not free) when RevenueCat errors or is unreachable', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const badStatus = jest.fn().mockResolvedValue(jsonResponse({}, 500));
    const network = jest.fn().mockRejectedValue(new Error('offline'));

    expect(await getEntitlementStatus(rcId(), 'sk_test', 'pro', { fetchImpl: badStatus, now: NOW })).toBe('unknown');
    expect(await getEntitlementStatus(rcId(), 'sk_test', 'pro', { fetchImpl: network, now: NOW })).toBe('unknown');
  });
});
