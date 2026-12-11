import { POST as briefingPOST } from '@/app/api/briefing+api';
import { POST as illuminatePOST } from '@/app/api/illuminate+api';

// Free tier / Pro gating across the paid AI routes (utils/aiAccess.ts).
// Its own file so the routes' module-level quota/caches start fresh.

const mockParse = jest.fn();

jest.mock('@anthropic-ai/sdk', () => {
  const actual = jest.requireActual('@anthropic-ai/sdk');
  const MockAnthropic = jest.fn().mockImplementation(() => ({ messages: { parse: mockParse } }));
  Object.setPrototypeOf(MockAnthropic, actual.default);
  return { __esModule: true, default: MockAnthropic };
});

jest.mock('@/utils/voiceTokens', () => ({ getVoiceTokens: jest.fn(async () => [[50, 51]]) }));
jest.mock('@upstash/redis', () => ({ Redis: jest.fn() }));

const FREE_LIMIT = 2;
const FUTURE = '2099-01-01T00:00:00Z';

let counter = 0;
const next = () => ++counter;

function rcUserId(): string {
  return `$RCAnonymousID:user${next()}`;
}

function illuminateRequest(
  { userId, ip = `10.9.0.${next()}`, body, proHint = false }:
  { userId?: string; ip?: string; body?: Record<string, unknown>; proHint?: boolean } = {}
): Request {
  const headers: Record<string, string> = { 'x-forwarded-for': ip };
  if (userId) headers['x-lightbulb-user-id'] = userId;
  if (proHint) headers['x-lightbulb-pro-hint'] = '1';
  return new Request('http://localhost/api/illuminate', {
    method: 'POST',
    headers,
    // Unique title per request so the shared fact/relevance cache never
    // hides whether Claude would have been called.
    body: JSON.stringify(body ?? { item: { title: `Paywall story ${next()}`, source: { name: 'BBC' } } }),
  });
}

function briefingRequest(userId?: string): Request {
  const headers: Record<string, string> = { 'x-forwarded-for': `10.9.1.${next()}` };
  if (userId) headers['x-lightbulb-user-id'] = userId;
  return new Request('http://localhost/api/briefing', {
    method: 'POST',
    headers,
    body: JSON.stringify({ items: [{ title: `Briefing ${next()}`, source: { name: 'BBC' } }] }),
  });
}

function revenueCatSays(entitlements: Record<string, unknown>) {
  return jest.fn().mockResolvedValue(
    new Response(JSON.stringify({ subscriber: { entitlements } }), { status: 200 })
  );
}

function mockBothLayers() {
  mockParse.mockImplementation(async (args: { system: string }) =>
    args.system.includes('neutral news analyst')
      ? { parsed_output: { summary: 'A summary.' } }
      : { parsed_output: { impact: 'An impact.' } }
  );
}

describe('paywall gating', () => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;

  beforeEach(() => {
    process.env.ANTHROPIC_API_KEY = 'test-key';
    process.env.PAYWALL_ENABLED = 'true';
    process.env.FREE_DAILY_ILLUMINATIONS = String(FREE_LIMIT);
    process.env.REVENUECAT_SECRET_KEY = 'sk_test';
    delete process.env.REVENUECAT_ENTITLEMENT_ID;
    mockBothLayers();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    global.fetch = originalFetch;
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });

  describe('illuminate', () => {
    it('allows the free daily uses, then answers 402 without calling Claude', async () => {
      global.fetch = revenueCatSays({});
      const userId = rcUserId();

      for (let i = 0; i < FREE_LIMIT; i++) {
        expect((await illuminatePOST(illuminateRequest({ userId }))).status).toBe(200);
      }
      mockParse.mockClear();

      const blocked = await illuminatePOST(illuminateRequest({ userId }));

      expect(blocked.status).toBe(402);
      expect(await blocked.json()).toMatchObject({ code: 'paywall', reason: 'daily_limit', freeDailyLimit: FREE_LIMIT });
      expect(mockParse).not.toHaveBeenCalled();
    });

    it('meters each user separately', async () => {
      global.fetch = revenueCatSays({});
      const heavyUser = rcUserId();
      for (let i = 0; i < FREE_LIMIT; i++) {
        await illuminatePOST(illuminateRequest({ userId: heavyUser }));
      }

      expect((await illuminatePOST(illuminateRequest({ userId: rcUserId() }))).status).toBe(200);
    });

    it('does not spend a free use when Claude fails', async () => {
      const userId = rcUserId();
      mockParse.mockRejectedValue(new Error('boom'));
      for (let i = 0; i < FREE_LIMIT + 1; i++) {
        expect((await illuminatePOST(illuminateRequest({ userId }))).status).toBe(502);
      }

      mockBothLayers();
      expect((await illuminatePOST(illuminateRequest({ userId }))).status).toBe(200);
    });

    it('never meters or blocks a relevance lookup, even past the limit', async () => {
      global.fetch = revenueCatSays({});
      const userId = rcUserId();
      for (let i = 0; i < FREE_LIMIT; i++) {
        await illuminatePOST(illuminateRequest({ userId }));
      }

      const peek = await illuminatePOST(illuminateRequest({
        userId,
        body: { item: { title: 'peek', source: { name: 'BBC' } }, needFact: false, relevanceLookupOnly: true },
      }));

      expect(peek.status).toBe(200);
    });

    it('lets a Pro user past the free limit, verified with RevenueCat', async () => {
      global.fetch = revenueCatSays({ pro: { expires_date: FUTURE } });
      const userId = rcUserId();

      for (let i = 0; i < FREE_LIMIT + 3; i++) {
        expect((await illuminatePOST(illuminateRequest({ userId }))).status).toBe(200);
      }
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining(encodeURIComponent(userId)),
        expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer sk_test' }) })
      );
    });

    it('unlocks right after purchase when the app sends the Pro hint', async () => {
      const userId = rcUserId();
      global.fetch = revenueCatSays({});
      for (let i = 0; i < FREE_LIMIT; i++) {
        await illuminatePOST(illuminateRequest({ userId }));
      }
      expect((await illuminatePOST(illuminateRequest({ userId }))).status).toBe(402);

      // User buys Pro; the short "free" cache would otherwise still block.
      global.fetch = revenueCatSays({ pro: { expires_date: FUTURE } });
      expect((await illuminatePOST(illuminateRequest({ userId }))).status).toBe(402);
      expect((await illuminatePOST(illuminateRequest({ userId, proHint: true }))).status).toBe(200);
    });

    it('a forged Pro hint alone does not grant access', async () => {
      global.fetch = revenueCatSays({});
      const userId = rcUserId();
      for (let i = 0; i < FREE_LIMIT; i++) {
        await illuminatePOST(illuminateRequest({ userId }));
      }

      expect((await illuminatePOST(illuminateRequest({ userId, proHint: true }))).status).toBe(402);
    });

    it('fails open when RevenueCat is unreachable', async () => {
      global.fetch = jest.fn().mockRejectedValue(new Error('offline'));
      const userId = rcUserId();

      for (let i = 0; i < FREE_LIMIT + 1; i++) {
        expect((await illuminatePOST(illuminateRequest({ userId }))).status).toBe(200);
      }
    });

    it('fails open when the paywall is on but no RevenueCat secret is configured', async () => {
      delete process.env.REVENUECAT_SECRET_KEY;
      const userId = rcUserId();

      for (let i = 0; i < FREE_LIMIT + 1; i++) {
        expect((await illuminatePOST(illuminateRequest({ userId }))).status).toBe(200);
      }
    });

    it('meters old clients with no user id by IP', async () => {
      const ip = `10.9.2.${next()}`;
      for (let i = 0; i < FREE_LIMIT; i++) {
        expect((await illuminatePOST(illuminateRequest({ ip }))).status).toBe(200);
      }

      expect((await illuminatePOST(illuminateRequest({ ip }))).status).toBe(402);
    });

    it('blocks web ids past the limit without asking RevenueCat', async () => {
      global.fetch = jest.fn();
      const userId = `web:${next()}`;
      for (let i = 0; i < FREE_LIMIT; i++) {
        await illuminatePOST(illuminateRequest({ userId }));
      }

      expect((await illuminatePOST(illuminateRequest({ userId }))).status).toBe(402);
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('changes nothing when PAYWALL_ENABLED is off', async () => {
      process.env.PAYWALL_ENABLED = 'false';
      global.fetch = jest.fn();
      const userId = rcUserId();

      for (let i = 0; i < FREE_LIMIT + 3; i++) {
        expect((await illuminatePOST(illuminateRequest({ userId }))).status).toBe(200);
      }
      expect(global.fetch).not.toHaveBeenCalled();
    });
  });

  describe('briefing', () => {
    beforeEach(() => {
      mockParse.mockResolvedValue({ parsed_output: { script: 'Good morning.' } });
    });

    it('is Pro-only for free users', async () => {
      global.fetch = revenueCatSays({});

      const response = await briefingPOST(briefingRequest(rcUserId()));

      expect(response.status).toBe(402);
      expect(await response.json()).toMatchObject({ code: 'paywall', reason: 'pro_feature' });
      expect(mockParse).not.toHaveBeenCalled();
    });

    it('works for Pro users', async () => {
      global.fetch = revenueCatSays({ pro: { expires_date: null } });

      expect((await briefingPOST(briefingRequest(rcUserId()))).status).toBe(200);
    });

    it('is open to everyone when PAYWALL_ENABLED is off', async () => {
      process.env.PAYWALL_ENABLED = 'false';

      expect((await briefingPOST(briefingRequest())).status).toBe(200);
    });
  });
});

describe('paywall: where the sides stand', () => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;
  const sides = { sides: [{ group: 'Supporters', position: 'They argue it helps.' }] };

  beforeEach(() => {
    process.env.ANTHROPIC_API_KEY = 'test-key';
    process.env.PAYWALL_ENABLED = 'true';
    process.env.FREE_DAILY_ILLUMINATIONS = String(FREE_LIMIT);
    process.env.REVENUECAT_SECRET_KEY = 'sk_test';
    delete process.env.REVENUECAT_ENTITLEMENT_ID;
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    global.fetch = originalFetch;
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });

  it('is withheld from free readers without blocking their explanation', async () => {
    global.fetch = revenueCatSays({});
    mockBothLayers();

    const response = await illuminatePOST(illuminateRequest({ userId: rcUserId(), body: { item: { title: `Sides ${next()}`, source: { name: 'BBC' } }, needSides: true } }));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ fact: { summary: 'A summary.' }, relevance: { impact: 'An impact.' }, sides: null, sidesLocked: true });
    expect(mockParse).toHaveBeenCalledTimes(2);
  });

  it('is given to Pro readers', async () => {
    global.fetch = revenueCatSays({ pro: { expires_date: FUTURE } });
    mockParse.mockResolvedValueOnce({ parsed_output: sides });

    const response = await illuminatePOST(illuminateRequest({
      userId: rcUserId(),
      body: { item: { title: `Sides ${next()}`, source: { name: 'BBC' } }, needFact: false, needRelevance: false, needSides: true },
    }));

    expect(await response.json()).toEqual({ sides: sides.sides });
  });

  it('a sides-only request never spends a free Illuminate', async () => {
    global.fetch = revenueCatSays({});
    mockBothLayers();
    const userId = rcUserId();
    for (let i = 0; i < FREE_LIMIT + 2; i++) {
      await illuminatePOST(illuminateRequest({ userId, body: { item: { title: `Sides ${next()}`, source: { name: 'BBC' } }, needFact: false, needRelevance: false, needSides: true } }));
    }

    expect((await illuminatePOST(illuminateRequest({ userId }))).status).toBe(200);
  });
});
