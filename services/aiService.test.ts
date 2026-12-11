import { AIExplanation, FactLayer, NewsItem, RelevanceLayer } from '@/types/news';

import { aiService } from './aiService';
import { aiConsentService } from './aiConsentService';
import { cacheService } from './cacheService';
import { PreferenceBucket, preferencesService } from './preferencesService';

jest.mock('./cacheService', () => ({
  cacheService: {
    getExplanation: jest.fn(),
    getRelevance: jest.fn(),
    getSides: jest.fn(),
    setFact: jest.fn(),
    setRelevance: jest.fn(),
    setSides: jest.fn(),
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
    mockCacheService.getSides.mockResolvedValue(null);
    mockPreferencesService.getPreferences.mockResolvedValue({});
    mockPreferencesService.getPreferenceBucket.mockReturnValue(unspecifiedBucket);
    global.fetch = jest.fn();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('returns the cached explanation without calling fetch when every layer is cached', async () => {
    mockCacheService.getExplanation.mockResolvedValue({ fact, relevance });
    mockCacheService.getSides.mockResolvedValue([]);

    const result = await aiService.explainNews(makeItem());

    expect(result).toEqual({ ...explanation, sides: [] });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('asks for a sports story in one answer, and keeps it', async () => {
    mockCacheService.getExplanation.mockResolvedValue({ fact: null, relevance: null });
    (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({ fact }) });
    const item = makeItem({ team: 'Eagles', story: 'It all.' });
    expect(await aiService.explainNews(item)).toEqual({ ...fact, impact: '' });
    const body = JSON.parse((global.fetch as jest.Mock).mock.calls[0][1].body);
    expect(body).toMatchObject({ item: { story: 'It all.' }, team: 'Eagles', needFact: true, needRelevance: false });

    mockCacheService.getExplanation.mockResolvedValue({ fact, relevance: null });
    expect(await aiService.explainNews(item)).toEqual({ ...fact, impact: '' });
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("doesn't ask AI about a sports story with one short line", async () => {
    expect(await aiService.explainNews(makeItem({ team: 'Sixers', description: 'A dud.' }))).toEqual({ summary: 'A dud.', impact: '', basis: 'blurb' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('requests both layers on a full cache miss, and caches both independently', async () => {
    mockCacheService.getExplanation.mockResolvedValue({ fact: null, relevance: null });
    mockPreferencesService.getPreferenceBucket.mockReturnValue({ ...unspecifiedBucket, stance: 'moderate' as any });
    await aiConsentService.set('allowed');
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
        }),
      })
    );
    expect(mockCacheService.setFact).toHaveBeenCalledWith(item, fact);
    expect(mockCacheService.setRelevance).toHaveBeenCalledWith(item, { ...unspecifiedBucket, stance: 'moderate' }, relevance);
  });

  it("never sends the reader's preferences without their yes", async () => {
    await aiConsentService.set('denied');
    mockCacheService.getExplanation.mockResolvedValue({ fact: null, relevance: null });
    mockPreferencesService.getPreferenceBucket.mockReturnValue({ age: '25-34', stance: 'moderate', region: 'miami', gender: 'woman' });
    (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({ fact, relevance }) });

    await aiService.explainNews(makeItem());

    expect(JSON.parse((global.fetch as jest.Mock).mock.calls[0][1].body).bucket).toEqual(unspecifiedBucket);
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
        }),
      })
    );
    // The already-cached fact layer isn't re-cached - only what came back fresh.
    expect(mockCacheService.setFact).not.toHaveBeenCalled();
    expect(mockCacheService.setRelevance).toHaveBeenCalledWith(item, unspecifiedBucket, relevance);
  });

  it('fails, never inventing an explanation, when the request fails', async () => {
    mockCacheService.getExplanation.mockResolvedValue({ fact: null, relevance: null });
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({ error: 'AI explanations are not configured on this server.' }),
    });

    await expect(aiService.explainNews(makeItem())).rejects.toThrow();
    expect(mockCacheService.setFact).not.toHaveBeenCalled();
    expect(mockCacheService.setRelevance).not.toHaveBeenCalled();
  });

  it('fails, never inventing an explanation, when offline', async () => {
    mockCacheService.getExplanation.mockResolvedValue({ fact: null, relevance: null });
    (global.fetch as jest.Mock).mockRejectedValue(new Error('Network request failed'));

    await expect(aiService.explainNews(makeItem())).rejects.toThrow();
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
    mockCacheService.getSides.mockResolvedValue(null);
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

  it('passes any other error on', async () => {
    global.fetch = jest.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'boom' }), { status: 502 }));

    await expect(aiService.explainNews(makeItem())).rejects.toThrow('boom');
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

describe('AIService "where the sides stand"', () => {
  const sides = [{ group: 'Supporters', position: 'They argue it helps.' }];

  beforeEach(() => {
    mockPreferencesService.getPreferences.mockResolvedValue({});
    mockPreferencesService.getPreferenceBucket.mockReturnValue(unspecifiedBucket);
    mockCacheService.getSides.mockResolvedValue(null);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('does not hold up the explanation for them', async () => {
    mockCacheService.getExplanation.mockResolvedValue({ fact, relevance });
    global.fetch = jest.fn();
    expect(await aiService.explainNews(makeItem())).toEqual(explanation);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('asks only for sides, and keeps them', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ sides }) });
    expect(await aiService.getSides(makeItem())).toEqual({ sides });
    expect(mockCacheService.setSides).toHaveBeenCalledWith(expect.anything(), sides);
    const body = JSON.parse((global.fetch as jest.Mock).mock.calls[0][1].body);
    expect(body).toMatchObject({ needFact: false, needRelevance: false, needSides: true });
    expect(body.bucket).toBeUndefined();
  });

  it('marks sides locked for a non-Pro reader, and never caches the locked state', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ sides: null, sidesLocked: true }) });
    expect(await aiService.getSides(makeItem())).toEqual({ sidesLocked: true });
    expect(mockCacheService.setSides).not.toHaveBeenCalled();
  });

  it('leaves them out when the request fails', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('offline'));
    expect(await aiService.getSides(makeItem())).toEqual({});
  });
});

describe('AIService full-text outlets', () => {
  beforeEach(() => {
    mockPreferencesService.getPreferences.mockResolvedValue({});
    mockPreferencesService.getPreferenceBucket.mockReturnValue(unspecifiedBucket);
    mockCacheService.getExplanation.mockResolvedValue({ fact: null, relevance: null });
    mockCacheService.getSides.mockResolvedValue(null);
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ fact, relevance, sides: [] }) });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('sends the article URL only for outlets that allow full-text reading', async () => {
    await aiService.explainNews(makeItem({ url: 'https://whyy.org/articles/a' }));
    await aiService.explainNews(makeItem({ url: 'https://www.nytimes.com/2026/a.html' }));

    const [whyy, nyt] = (global.fetch as jest.Mock).mock.calls.map(([, init]) => JSON.parse(init.body).item);
    expect(whyy.url).toBe('https://whyy.org/articles/a');
    expect(nyt).not.toHaveProperty('url');
  });
  it('sends other outlets\' coverage of the same story, minus the same outlet', async () => {
    const item = makeItem();
    const other = makeItem({ title: 'Other take', description: 'Other summary.', source: { ...item.source, name: 'NPR' } });
    await aiService.explainNews(item, [other, makeItem({ title: 'Same outlet' })]);

    const sent = JSON.parse((global.fetch as jest.Mock).mock.calls[0][1].body).item;
    expect(sent.related).toEqual([{ title: 'Other take', source: { name: 'NPR' }, description: 'Other summary.' }]);
  });

  it('sends no related field when there is no other coverage', async () => {
    await aiService.explainNews(makeItem());
    expect(JSON.parse((global.fetch as jest.Mock).mock.calls[0][1].body).item).not.toHaveProperty('related');
  });
});
