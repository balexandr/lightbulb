import { AIExplanation, FactLayer, NewsItem, RelevanceLayer } from '@/types/news';

import { aiService } from './aiService';
import { cacheService } from './cacheService';
import { PreferenceBucket, preferencesService } from './preferencesService';

jest.mock('./cacheService', () => ({
  cacheService: {
    getExplanation: jest.fn(),
    getRelevance: jest.fn(),
    setFact: jest.fn(),
    setRelevance: jest.fn(),
  },
}));

jest.mock('./preferencesService', () => ({
  preferencesService: {
    getPreferences: jest.fn(),
    getPreferenceBucket: jest.fn(),
  },
}));

const mockCacheService = cacheService as jest.Mocked<typeof cacheService>;
const mockPreferencesService = preferencesService as jest.Mocked<typeof preferencesService>;

const unspecifiedBucket: PreferenceBucket = { age: 'unspecified', stance: 'unspecified', region: 'unspecified', gender: 'unspecified' };

function makeItem(overrides: Partial<NewsItem> = {}): NewsItem {
  return {
    id: 'id-1',
    title: 'Something happened',
    url: 'https://example.com/story',
    source: { name: 'BBC', type: 'rss' },
    publishedAt: new Date('2024-01-01'),
    domain: 'example.com',
    ...overrides,
  };
}

const fact: FactLayer = { summary: 'summary' };
const relevance: RelevanceLayer = { impact: 'impact' };
const explanation: AIExplanation = { ...fact, ...relevance };

describe('AIService.explainNews', () => {
  beforeEach(() => {
    mockPreferencesService.getPreferences.mockResolvedValue({});
    mockPreferencesService.getPreferenceBucket.mockReturnValue(unspecifiedBucket);
    global.fetch = jest.fn();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('returns the cached explanation without calling fetch when both layers are cached', async () => {
    mockCacheService.getExplanation.mockResolvedValue({ fact, relevance });

    const result = await aiService.explainNews(makeItem());

    expect(result).toEqual(explanation);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('requests both layers on a full cache miss, and caches both independently', async () => {
    mockCacheService.getExplanation.mockResolvedValue({ fact: null, relevance: null });
    mockPreferencesService.getPreferenceBucket.mockReturnValue({ ...unspecifiedBucket, stance: 'moderate' as any });
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({ fact, relevance }),
    });

    const item = makeItem();
    const result = await aiService.explainNews(item);

    expect(result).toEqual(explanation);
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/illuminate',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'Content-Type': 'application/json', 'X-Lightbulb-User-Id': expect.any(String) }),
        body: JSON.stringify({
          item: { title: item.title, domain: item.domain, source: { name: item.source.name } },
          bucket: { ...unspecifiedBucket, stance: 'moderate' },
          needFact: true,
          needRelevance: true,
          factSummary: undefined,
        }),
      })
    );
    expect(mockCacheService.setFact).toHaveBeenCalledWith(item, fact);
    expect(mockCacheService.setRelevance).toHaveBeenCalledWith(item, { ...unspecifiedBucket, stance: 'moderate' }, relevance);
  });

  it('requests only the missing layer on a partial cache hit', async () => {
    mockCacheService.getExplanation.mockResolvedValue({ fact, relevance: null });
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({ relevance }),
    });

    const item = makeItem();
    const result = await aiService.explainNews(item);

    expect(result).toEqual(explanation);
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/illuminate',
      expect.objectContaining({
        body: JSON.stringify({
          item: { title: item.title, domain: item.domain, source: { name: item.source.name } },
          bucket: unspecifiedBucket,
          needFact: false,
          needRelevance: true,
          factSummary: fact.summary,
        }),
      })
    );
    // The already-cached fact layer isn't re-cached - only what came back fresh.
    expect(mockCacheService.setFact).not.toHaveBeenCalled();
    expect(mockCacheService.setRelevance).toHaveBeenCalledWith(item, unspecifiedBucket, relevance);
  });

  it('falls back to a mock explanation when the request fails, without caching it', async () => {
    mockCacheService.getExplanation.mockResolvedValue({ fact: null, relevance: null });
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({ error: 'AI explanations are not configured on this server.' }),
    });

    const item = makeItem();
    const result = await aiService.explainNews(item);

    expect(result.summary).toContain(item.title);
    // A transient failure shouldn't poison the shared cache with
    // placeholder boilerplate for every later reader of this article.
    expect(mockCacheService.setFact).not.toHaveBeenCalled();
    expect(mockCacheService.setRelevance).not.toHaveBeenCalled();
  });

  it('falls back to a mock explanation when fetch itself throws (e.g. offline), without caching it', async () => {
    mockCacheService.getExplanation.mockResolvedValue({ fact: null, relevance: null });
    (global.fetch as jest.Mock).mockRejectedValue(new Error('Network request failed'));

    const item = makeItem();
    const result = await aiService.explainNews(item);

    expect(result.summary).toContain(item.title);
    expect(mockCacheService.setFact).not.toHaveBeenCalled();
    expect(mockCacheService.setRelevance).not.toHaveBeenCalled();
  });
});

describe('AIService.peekRelevance (§19.1 - must never generate)', () => {
  const otherBucket: PreferenceBucket = { age: '55-64', stance: 'conservative', region: 'unspecified', gender: 'unspecified' };

  beforeEach(() => {
    global.fetch = jest.fn();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('returns a device-local cache hit without touching the network at all', async () => {
    mockCacheService.getRelevance.mockResolvedValue(relevance);

    const result = await aiService.peekRelevance(makeItem(), otherBucket);

    expect(result).toEqual(relevance);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('on a local miss, asks the server in lookup-only mode and caches a hit locally', async () => {
    mockCacheService.getRelevance.mockResolvedValue(null);
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({ relevance }),
    });

    const item = makeItem();
    const result = await aiService.peekRelevance(item, otherBucket);

    expect(result).toEqual(relevance);
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/illuminate',
      expect.objectContaining({
        body: JSON.stringify({
          item: { title: item.title, domain: item.domain, source: { name: item.source.name } },
          bucket: otherBucket,
          needFact: false,
          needRelevance: true,
          relevanceLookupOnly: true,
        }),
      })
    );
    expect(mockCacheService.setRelevance).toHaveBeenCalledWith(item, otherBucket, relevance);
  });

  it('returns null, without any mock fallback, when the server has nothing cached for this lens', async () => {
    mockCacheService.getRelevance.mockResolvedValue(null);
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({ relevance: null }),
    });

    const result = await aiService.peekRelevance(makeItem(), otherBucket);

    expect(result).toBeNull();
    expect(mockCacheService.setRelevance).not.toHaveBeenCalled();
  });

  it('returns null, not a mock explanation, when the request fails', async () => {
    mockCacheService.getRelevance.mockResolvedValue(null);
    (global.fetch as jest.Mock).mockResolvedValue({ ok: false, status: 500 });

    const result = await aiService.peekRelevance(makeItem(), otherBucket);

    expect(result).toBeNull();
  });

  it('returns null, not a mock explanation, when fetch itself throws', async () => {
    mockCacheService.getRelevance.mockResolvedValue(null);
    (global.fetch as jest.Mock).mockRejectedValue(new Error('offline'));

    const result = await aiService.peekRelevance(makeItem(), otherBucket);

    expect(result).toBeNull();
  });
});

describe('AIService.explainNews paywall handling', () => {
  beforeEach(() => {
    mockPreferencesService.getPreferences.mockResolvedValue({});
    mockPreferencesService.getPreferenceBucket.mockReturnValue(unspecifiedBucket);
    mockCacheService.getExplanation.mockResolvedValue({ fact: null, relevance: null });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('throws a PaywallError on a paywall 402 instead of returning a placeholder', async () => {
    global.fetch = jest.fn().mockResolvedValue(
      new Response(JSON.stringify({ code: 'paywall', reason: 'daily_limit', freeDailyLimit: 3, error: 'out' }), { status: 402 })
    );

    await expect(aiService.explainNews(makeItem())).rejects.toMatchObject({
      name: 'PaywallError',
      reason: 'daily_limit',
      freeDailyLimit: 3,
    });
    expect(mockCacheService.setFact).not.toHaveBeenCalled();
  });

  it('still falls back to the placeholder for a non-paywall error', async () => {
    global.fetch = jest.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'boom' }), { status: 502 }));

    const result = await aiService.explainNews(makeItem());

    expect(result.summary).toContain('developing story');
  });
});

describe('AIService sends the feed description', () => {
  beforeEach(() => {
    mockPreferencesService.getPreferences.mockResolvedValue({});
    mockPreferencesService.getPreferenceBucket.mockReturnValue(unspecifiedBucket);
    mockCacheService.getExplanation.mockResolvedValue({ fact: null, relevance: null });
    mockCacheService.getRelevance.mockResolvedValue(null);
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ fact, relevance }) });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('includes it when explaining, and in lookups so the server cache key matches', async () => {
    const item = makeItem({ description: 'Employers no longer report workforce data.' });

    await aiService.explainNews(item);
    await aiService.peekRelevance(item, unspecifiedBucket);

    for (const [, init] of (global.fetch as jest.Mock).mock.calls) {
      expect(JSON.parse(init.body).item.description).toBe('Employers no longer report workforce data.');
    }
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });
});
