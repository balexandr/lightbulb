import { FOOD_FEEDS } from '@/constants/foodSources';
import michelin from '@/constants/michelin.json';
import { CITY_REGIONS, Region, RSSFeedConfig } from '@/constants/newsConfig';
import { rssParser } from '@/services/parsers/rssParser';
import { getClientIp } from '@/utils/clientIp';
import { FoodAndDrink, FoodStory, kindOf, MichelinPick } from '@/utils/food';
import { RateLimiter } from '@/utils/rateLimiter';
import { createSharedCache } from '@/utils/sharedCache';

// Food & Drink for a city: the MICHELIN Guide's stars and Bib Gourmands
// (kept in the repo, see scripts/michelin-picks.mjs) and the local food
// press's headlines. The app says which city, and nothing else.

const rateLimiter = new RateLimiter(60, 10 * 60 * 1000);

const STORIES_MS = 3 * 60 * 60 * 1000;
// News goes stale; a guide is good for a season.
const NEWS_DAYS = 45;
const GUIDE_DAYS = 120;
const TIMEOUT_MS = 10000;

const PICKS = michelin as Partial<Record<Region, MichelinPick[]>>;
const storiesCache = createSharedCache<FoodStory[]>('food:stories:', STORIES_MS, 50);
const inFlight = new Map<string, Promise<FoodStory[]>>();

async function fetchStories(region: Region): Promise<FoodStory[]> {
  const feeds = FOOD_FEEDS[region];
  if (!feeds?.length) return [];
  const cached = await storiesCache.get(region);
  if (cached) return cached;
  let loading = inFlight.get(region);
  if (!loading) {
    loading = (async () => {
      const results = await Promise.allSettled(
        feeds.map(async feed => {
          const response = await fetch(feed.url, {
            headers: { 'User-Agent': 'Lightbulb News App/1.0', Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*' },
            signal: AbortSignal.timeout(TIMEOUT_MS),
          });
          if (!response.ok) throw new Error(`${feed.outlet} answered ${response.status}`);
          // Only the headline, link and picture are kept.
          return rssParser.parseFeed(await response.text(), { name: feed.outlet, url: feed.url } as RSSFeedConfig).map(
            (item): FoodStory => ({
              title: item.title,
              url: item.url,
              outlet: feed.outlet,
              ...(item.imageUrl?.startsWith('https://') ? { image: item.imageUrl } : {}),
              publishedAt: item.publishedAt.toISOString(),
              kind: kindOf(item.title),
            })
          );
        })
      );
      results.forEach(result => result.status === 'rejected' && console.error('Food feed failed:', result.reason?.message ?? result.reason));
      const now = Date.now();
      const seen = new Set<string>();
      const stories = results
        .flatMap(result => (result.status === 'fulfilled' ? result.value : []))
        .filter(story => {
          const days = (now - Date.parse(story.publishedAt)) / (24 * 60 * 60 * 1000);
          // A headline has words; a tag page ("ellen yin") doesn't.
          if (story.title.split(/\s+/).length < 4 || !story.url.startsWith('https://') || seen.has(story.url) || days > (story.kind === 'guide' ? GUIDE_DAYS : NEWS_DAYS)) return false;
          seen.add(story.url);
          return true;
        })
        .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
      if (stories.length) await storiesCache.set(region, stories);
      return stories;
    })().finally(() => inFlight.delete(region));
    inFlight.set(region, loading);
  }
  return loading;
}

export async function GET(request: Request): Promise<Response> {
  const rateLimit = rateLimiter.check(getClientIp(request));
  if (rateLimit.limited) {
    return Response.json({ error: 'Too many requests.' }, { status: 429, headers: { 'Retry-After': String(rateLimit.retryAfterSeconds) } });
  }
  const region = new URL(request.url).searchParams.get('region') as Region;
  if (!CITY_REGIONS.includes(region)) {
    return Response.json({ error: 'A known city is required.' }, { status: 400 });
  }
  const answer: FoodAndDrink = { picks: PICKS[region] ?? [], stories: await fetchStories(region) };
  return Response.json(answer);
}
