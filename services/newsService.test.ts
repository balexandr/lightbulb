import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';

import { featureFlagsService } from './featureFlagsService';
import { carriedOver, deduplicatePosts, feedsForRegion, filterPosts, NewsService, sortPosts } from './newsService';
import { CITY_REGIONS, feedServesRegion, isLocalFeed, RSS_FEEDS } from '@/constants/newsConfig';
import { FULL_TEXT_HOSTS } from '@/utils/fullTextHosts';
import { DEFAULT_FEATURE_FLAGS } from '@/types/featureFlags';
import { NewsItem } from '@/types/news';

jest.mock('axios');
jest.mock('./featureFlagsService');

const mockedAxios = axios as jest.Mocked<typeof axios>;
const mockedFlags = featureFlagsService as jest.Mocked<typeof featureFlagsService>;

function makeItem(overrides: Partial<NewsItem> = {}): NewsItem {
  return {
    id: overrides.id ?? 'id-1',
    title: 'A headline',
    url: 'https://example.com/a',
    source: { name: 'BBC', type: 'rss' },
    publishedAt: new Date('2024-01-01T00:00:00Z'),
    ...overrides,
  };
}

describe('deduplicatePosts', () => {
  it('keeps a single post when there are no duplicate URLs', () => {
    const posts = [makeItem({ id: 'a', url: 'https://example.com/a' })];
    expect(deduplicatePosts(posts)).toHaveLength(1);
  });

  it('prefers RSS over reddit for the same URL, regardless of order', () => {
    const rss = makeItem({ id: 'rss', url: 'https://example.com/story', source: { name: 'BBC', type: 'rss' } });
    const reddit = makeItem({ id: 'reddit', url: 'https://example.com/story', source: { name: 'r/worldnews', type: 'reddit' } });

    expect(deduplicatePosts([reddit, rss]).map(p => p.id)).toEqual(['rss']);
    expect(deduplicatePosts([rss, reddit]).map(p => p.id)).toEqual(['rss']);
  });

  it('keeps the higher-scoring post when both duplicates are from reddit', () => {
    const low = makeItem({ id: 'low', url: 'https://example.com/story', source: { name: 'r/worldnews', type: 'reddit' }, score: 5 });
    const high = makeItem({ id: 'high', url: 'https://example.com/story', source: { name: 'r/technology', type: 'reddit' }, score: 50 });

    expect(deduplicatePosts([low, high]).map(p => p.id)).toEqual(['high']);
    expect(deduplicatePosts([high, low]).map(p => p.id)).toEqual(['high']);
  });
});

describe('filterPosts', () => {
  it('always keeps RSS posts regardless of filter config', () => {
    const rss = makeItem({ source: { name: 'BBC', type: 'rss' }, url: 'not-a-url', score: 0 });
    expect(filterPosts([rss])).toEqual([rss]);
  });

  it('drops reddit posts whose link is not external', () => {
    const post = makeItem({ source: { name: 'r/worldnews', type: 'reddit' }, url: '/r/worldnews/comments/xyz', score: 100 });
    expect(filterPosts([post], { requireExternalLink: true })).toEqual([]);
  });

  it('drops reddit posts from untrusted domains when requireNewsDomain is set', () => {
    const post = makeItem({
      source: { name: 'r/worldnews', type: 'reddit' },
      url: 'https://example.com/story',
      domain: 'randomblog.com',
      score: 100,
    });
    expect(filterPosts([post], { requireExternalLink: true, requireNewsDomain: true })).toEqual([]);
  });

  it('drops reddit posts below the minimum score threshold', () => {
    const post = makeItem({ source: { name: 'r/worldnews', type: 'reddit' }, url: 'https://reuters.com/story', domain: 'reuters.com', score: 1 });
    expect(filterPosts([post], { minScore: 10 })).toEqual([]);
  });

  it('keeps reddit posts that satisfy every configured rule', () => {
    const post = makeItem({ source: { name: 'r/worldnews', type: 'reddit' }, url: 'https://reuters.com/story', domain: 'reuters.com', score: 50 });
    expect(filterPosts([post], { requireExternalLink: true, requireNewsDomain: true, minScore: 10 })).toEqual([post]);
  });
});

describe('NewsService Reddit gating', () => {
  let newsService: NewsService;

  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
    newsService = new NewsService();
    mockedAxios.get.mockRejectedValue(new Error('no RSS in this test'));
  });

  it('does not fetch Reddit when the feature flag is off', async () => {
    mockedFlags.getFlags.mockResolvedValue({ ...DEFAULT_FEATURE_FLAGS, redditEnabled: false });

    await newsService.fetchAllNews();

    const calledUrls = mockedAxios.get.mock.calls.map(([url]) => String(url));
    expect(calledUrls.some(url => url.includes('reddit.com'))).toBe(false);
  });

  it('fetches Reddit when the feature flag is on', async () => {
    mockedFlags.getFlags.mockResolvedValue({ ...DEFAULT_FEATURE_FLAGS, redditEnabled: true });

    await newsService.fetchAllNews();

    const calledUrls = mockedAxios.get.mock.calls.map(([url]) => String(url));
    expect(calledUrls.some(url => url.includes('reddit.com'))).toBe(true);
  });
});

describe('NewsService proxy retry', () => {
  let newsService: NewsService;

  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
    newsService = new NewsService();
    mockedFlags.getFlags.mockResolvedValue({ ...DEFAULT_FEATURE_FLAGS, redditEnabled: false });
  });

  it('recovers a feed that fails once but succeeds on retry (transient proxy blip)', async () => {
    const rssXml = `<?xml version="1.0"?><rss><channel><item><title>Headline</title><link>https://example.com/a</link><pubDate>Mon, 01 Jan 2024 00:00:00 GMT</pubDate></item></channel></rss>`;
    mockedAxios.get.mockImplementation((url: string) => {
      const calls = mockedAxios.get.mock.calls.filter(([calledUrl]) => calledUrl === url).length;
      if (calls === 1) {
        return Promise.reject(new Error('transient proxy failure'));
      }
      return Promise.resolve({ data: rssXml });
    });

    const items = await newsService.fetchAllNews();

    expect(items.length).toBeGreaterThan(0);
  });

  it('gives up on a feed after every retry attempt fails', async () => {
    mockedAxios.get.mockRejectedValue(new Error('sustained proxy outage'));

    const items = await newsService.fetchAllNews();

    expect(items).toEqual([]);
  });
});

describe('NewsService caching', () => {
  let newsService: NewsService;

  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
    newsService = new NewsService();
    mockedFlags.getFlags.mockResolvedValue({ ...DEFAULT_FEATURE_FLAGS, redditEnabled: false });
  });

  it('does not cache a totally empty result, so the next load retries instead of staying empty', async () => {
    mockedAxios.get.mockRejectedValue(new Error('sustained proxy outage'));

    await newsService.fetchAllNews();
    expect(await AsyncStorage.getItem('@lightbulb_news_cache')).toBeNull();
  });

  it('caches a non-empty result and serves it back without refetching', async () => {
    const rssXml = `<?xml version="1.0"?><rss><channel><item><title>Headline</title><link>https://example.com/a</link><pubDate>Mon, 01 Jan 2024 00:00:00 GMT</pubDate></item></channel></rss>`;
    mockedAxios.get.mockResolvedValue({ data: rssXml });

    const first = await newsService.fetchAllNews();
    expect(first.length).toBeGreaterThan(0);

    jest.clearAllMocks();
    const second = await newsService.fetchAllNews();

    expect(mockedAxios.get).not.toHaveBeenCalled();
    expect(second.length).toBe(first.length);
  });
  it('shows saved news when a refresh fails, and says when it was saved', async () => {
    const rssXml = `<?xml version="1.0"?><rss><channel><item><title>Headline</title><link>https://example.com/a</link><pubDate>Mon, 01 Jan 2024 00:00:00 GMT</pubDate></item></channel></rss>`;
    mockedAxios.get.mockResolvedValue({ data: rssXml });
    await newsService.fetchAllNews(undefined, undefined, 'philadelphia');
    expect(newsService.savedAt).toBeNull();

    await newsService.clearCache();
    mockedAxios.get.mockRejectedValue(new Error('offline'));
    const saved = await newsService.fetchAllNews(undefined, undefined, 'philadelphia');
    expect(saved[0].title).toBe('Headline');
    expect(newsService.savedAt).toBeInstanceOf(Date);
    // Never another city's.
    expect(await newsService.fetchAllNews(undefined, undefined, 'miami')).toEqual([]);

    mockedAxios.get.mockResolvedValue({ data: rssXml });
    await newsService.fetchAllNews(undefined, undefined, 'philadelphia');
    expect(newsService.savedAt).toBeNull();
  });

  it('refetches instead of serving a feed cached for a different city', async () => {
    const rssXml = `<?xml version="1.0"?><rss><channel><item><title>Headline</title><link>https://example.com/a</link><pubDate>Mon, 01 Jan 2024 00:00:00 GMT</pubDate></item></channel></rss>`;
    mockedAxios.get.mockResolvedValue({ data: rssXml });

    await newsService.fetchAllNews(undefined, undefined, 'philadelphia');
    jest.clearAllMocks();
    await newsService.fetchAllNews(undefined, undefined, 'kansas-city');

    expect(mockedAxios.get).toHaveBeenCalled();
  });
});

describe('local feeds by city', () => {
  it('fetches national feeds plus only the reader\'s own city', () => {
    const names = feedsForRegion('kansas-city').map(f => f.name);
    expect(names).toEqual(expect.arrayContaining(['BBC', 'NPR', 'KCUR']));
    expect(names).not.toEqual(expect.arrayContaining(['WHYY']));
    expect(feedsForRegion('unspecified').some(isLocalFeed)).toBe(false);
  });

  it('gives a statewide outlet to every city it covers', () => {
    for (const city of ['houston', 'dallas', 'austin', 'san-antonio'] as const) {
      expect(feedsForRegion(city).map(f => f.name)).toContain('Texas Tribune');
    }
  });

  it('has at least one local source for every city in the picker, and no orphan cities', () => {
    for (const city of CITY_REGIONS) {
      expect(RSS_FEEDS.some(feed => feedServesRegion(feed, city))).toBe(true);
    }
    for (const feed of RSS_FEEDS.filter(isLocalFeed)) {
      for (const region of feed.localRegions!) expect(CITY_REGIONS).toContain(region);
    }
  });

  it('lets AI read full articles only from local outlets in the feed list', () => {
    const localHosts = RSS_FEEDS.filter(isLocalFeed).map(feed => new URL(feed.url).hostname);
    for (const host of FULL_TEXT_HOSTS) {
      expect(localHosts.some(h => h === host || h.endsWith(`.${host}`))).toBe(true);
    }
  });
});

describe('NewsService progressive loading', () => {
  let newsService: NewsService;

  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
    newsService = new NewsService();
    mockedFlags.getFlags.mockResolvedValue({ ...DEFAULT_FEATURE_FLAGS, redditEnabled: false });
  });

  function rssXmlFor(title: string): string {
    return `<?xml version="1.0"?><rss><channel><item><title>${title}</title><link>https://example.com/${title}</link><pubDate>Mon, 01 Jan 2024 00:00:00 GMT</pubDate></item></channel></rss>`;
  }

  it('calls onProgress once per source as it resolves, ending with the same result fetchAllNews resolves to', async () => {
    mockedAxios.get.mockImplementation((url: string) => {
      const feed = RSS_FEEDS.find(f => f.url === url);
      return Promise.resolve({ data: rssXmlFor(feed?.name ?? 'Unknown') });
    });

    const progressSnapshots: number[] = [];
    const finalResult = await newsService.fetchAllNews(undefined, partial => {
      progressSnapshots.push(partial.length);
    });

    expect(progressSnapshots.length).toBeGreaterThan(1);
    // Monotonically non-decreasing - progress never regresses as more sources arrive.
    for (let i = 1; i < progressSnapshots.length; i++) {
      expect(progressSnapshots[i]).toBeGreaterThanOrEqual(progressSnapshots[i - 1]);
    }
    expect(progressSnapshots[progressSnapshots.length - 1]).toBe(finalResult.length);
  });

  it('does not call onProgress at all when the result is served from cache', async () => {
    mockedAxios.get.mockResolvedValue({ data: rssXmlFor('Cached Headline') });
    await newsService.fetchAllNews();

    jest.clearAllMocks();
    const onProgress = jest.fn();
    await newsService.fetchAllNews(undefined, onProgress);

    expect(onProgress).not.toHaveBeenCalled();
    expect(mockedAxios.get).not.toHaveBeenCalled();
  });
});

describe('sortPosts', () => {
  it('sorts by publish date, newest first', () => {
    const older = makeItem({ id: 'older', publishedAt: new Date('2024-01-01') });
    const newer = makeItem({ id: 'newer', publishedAt: new Date('2024-06-01') });

    expect(sortPosts([older, newer]).map(p => p.id)).toEqual(['newer', 'older']);
  });

  it('does not let a long headline jump ahead of a newer story', () => {
    const short = makeItem({ id: 'short', title: 'Short', publishedAt: new Date('2024-06-01') });
    const long = makeItem({ id: 'long', title: 'A'.repeat(120), publishedAt: new Date('2024-01-01') });

    expect(sortPosts([long, short]).map(p => p.id)).toEqual(['short', 'long']);
  });
});

describe('carriedOver', () => {
  const now = Date.parse('2026-12-16T12:00:00Z');
  const item = (id: string, source: string, hoursAgo: number) =>
    ({ id, title: id, url: `https://x.com/${id}`, source: { name: source, icon: '', type: 'rss' }, publishedAt: new Date(now - hoursAgo * 3600_000), domain: 'x.com' }) as NewsItem;

  it("keeps the last edition's stories from sources that didn't come back", () => {
    const saved = [item('a', 'WHYY', 2), item('b', 'Billy Penn', 3)];
    const fresh = [item('c', 'WHYY', 1)];
    expect(carriedOver(saved, fresh, now).map(i => i.id)).toEqual(['b']);
  });

  it('lets a source that stays down fade out after three days', () => {
    expect(carriedOver([item('old', 'Billy Penn', 24 * 4)], [], now)).toEqual([]);
  });
});
