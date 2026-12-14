import { GET } from '@/app/api/flags+api';

jest.mock('@upstash/redis', () => ({ Redis: jest.fn() }));

describe('GET /api/flags', () => {
  const originalRedditEnabled = process.env.FEATURE_REDDIT_ENABLED;
  const originalOAuthCompliant = process.env.REDDIT_OAUTH_COMPLIANT;

  afterEach(() => {
    process.env.FEATURE_REDDIT_ENABLED = originalRedditEnabled;
    process.env.REDDIT_OAUTH_COMPLIANT = originalOAuthCompliant;
  });

  it('offers morning alerts only once the server can send them', async () => {
    const env = process.env;
    try {
      process.env = { ...env, UPSTASH_REDIS_REST_URL: 'https://x', UPSTASH_REDIS_REST_TOKEN: 't', ALERT_CRON_SECRET: undefined };
      expect(await (await GET()).json()).toMatchObject({ alertsEnabled: false });
      process.env = { ...process.env, ALERT_CRON_SECRET: 's' };
      expect(await (await GET()).json()).toMatchObject({ alertsEnabled: true });
    } finally {
      process.env = env;
    }
  });

  it('defaults redditEnabled to false when both env vars are unset', async () => {
    delete process.env.FEATURE_REDDIT_ENABLED;
    delete process.env.REDDIT_OAUTH_COMPLIANT;

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ redditEnabled: false });
  });

  it('reads redditEnabled=true from the env var when OAuth compliance is also confirmed', async () => {
    process.env.FEATURE_REDDIT_ENABLED = 'true';
    process.env.REDDIT_OAUTH_COMPLIANT = 'true';

    const response = await GET();

    expect(await response.json()).toMatchObject({ redditEnabled: true });
  });

  it('treats any non-"true" value as false', async () => {
    process.env.FEATURE_REDDIT_ENABLED = 'yes';
    process.env.REDDIT_OAUTH_COMPLIANT = 'true';

    const response = await GET();

    expect(await response.json()).toMatchObject({ redditEnabled: false });
  });

  it('is case-insensitive', async () => {
    process.env.FEATURE_REDDIT_ENABLED = 'TRUE';
    process.env.REDDIT_OAUTH_COMPLIANT = 'TRUE';

    const response = await GET();

    expect(await response.json()).toMatchObject({ redditEnabled: true });
  });

  it('stays disabled when FEATURE_REDDIT_ENABLED is true but OAuth compliance is not confirmed (§12.1 guard)', async () => {
    process.env.FEATURE_REDDIT_ENABLED = 'true';
    delete process.env.REDDIT_OAUTH_COMPLIANT;

    const response = await GET();

    expect(await response.json()).toMatchObject({ redditEnabled: false });
  });

  it('stays disabled when OAuth compliance is confirmed but the feature flag itself is off', async () => {
    delete process.env.FEATURE_REDDIT_ENABLED;
    process.env.REDDIT_OAUTH_COMPLIANT = 'true';

    const response = await GET();

    expect(await response.json()).toMatchObject({ redditEnabled: false });
  });

  describe('paywall flags', () => {
    const originalEnabled = process.env.PAYWALL_ENABLED;
    const originalLimit = process.env.FREE_DAILY_ILLUMINATIONS;

    afterEach(() => {
      if (originalEnabled === undefined) delete process.env.PAYWALL_ENABLED;
      else process.env.PAYWALL_ENABLED = originalEnabled;
      if (originalLimit === undefined) delete process.env.FREE_DAILY_ILLUMINATIONS;
      else process.env.FREE_DAILY_ILLUMINATIONS = originalLimit;
    });

    it('ships dark: paywall off with the default free limit when env vars are unset', async () => {
      delete process.env.PAYWALL_ENABLED;
      delete process.env.FREE_DAILY_ILLUMINATIONS;

      const response = await GET();

      expect(await response.json()).toMatchObject({ paywallEnabled: false, freeDailyIlluminations: 3 });
    });

    it('reports the paywall and a custom free limit from env', async () => {
      process.env.PAYWALL_ENABLED = 'true';
      process.env.FREE_DAILY_ILLUMINATIONS = '5';

      const response = await GET();

      expect(await response.json()).toMatchObject({ paywallEnabled: true, freeDailyIlluminations: 5 });
    });

    it('falls back to the default limit for a garbage value', async () => {
      process.env.FREE_DAILY_ILLUMINATIONS = 'lots';

      const response = await GET();

      expect(await response.json()).toMatchObject({ freeDailyIlluminations: 3 });
    });
  });
});
