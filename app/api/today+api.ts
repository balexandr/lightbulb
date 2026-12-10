import { Region, REGION_LABELS } from '@/constants/newsConfig';
import { FactLayer, NewsItem, RelevanceLayer } from '@/types/news';
import { createAiClient } from '@/utils/aiBudget';
import { getClientIp } from '@/utils/clientIp';
import { MemoryCache } from '@/utils/memoryCache';
import { RateLimiter } from '@/utils/rateLimiter';
import { editionDate } from '@/utils/regionTime';
import { fetchCityNews } from '@/utils/serverNews';
import { createSharedCache } from '@/utils/sharedCache';
import { anthropicErrorResponse, normalizeItem } from '@/utils/storyExplainer';
import { buildRelatedArticlesIndex } from '@/utils/storyClustering';
import { pickTodayCandidates } from '@/utils/todayCandidates';
import { findAffecting, PICK_VERSION } from '@/utils/todayPicker';

// "What affects you today", plus a ranking of the city's biggest stories
// (utils/todayPicker.ts). Free for everyone and never metered, so it's made
// once per city per day and shared: the AI bill grows with cities, not
// readers. That's also why the server reads the news itself rather than
// taking stories from the app - nobody can plant a story for a whole city.
interface Today {
  stories: { item: NewsItem; fact: FactLayer; relevance: RelevanceLayer }[];
  // Ids, biggest first.
  frontPage: string[];
}

const rateLimiter = new RateLimiter(30, 10 * 60 * 1000);

const TTL_MS = 36 * 60 * 60 * 1000;
const todayCache = createSharedCache<Today>('today:', TTL_MS, 200);
// In front of the shared one, so a Redis outage can't mean paying again
// for every reader.
const localCache = new MemoryCache<Today>(TTL_MS, 200);
// Readers who arrive while it's being made wait for that one.
const inFlight = new Map<string, Promise<Today | Response>>();
// After a failure, how long before anyone's request may try (and pay) again.
const recentFailures = new MemoryCache<true>(15 * 60 * 1000, 200);

const unavailable = () => Response.json({ error: 'Not available right now.' }, { status: 502 });

async function makeToday(key: string, region: Region, apiKey: string): Promise<Today | Response> {
  const saved = await todayCache.get(key);
  if (saved) {
    localCache.set(key, saved);
    return saved;
  }
  try {
    const news = await fetchCityNews(region);
    const candidates = pickTodayCandidates(news, buildRelatedArticlesIndex(news), region);
    if (candidates.length === 0) throw new Error('no news loaded');
    const items = candidates.map(item =>
      normalizeItem({ title: item.title, domain: item.domain, source: { name: item.source.name }, description: item.description, url: item.url })
    );
    const { stories, frontPage, failures } = await findAffecting(createAiClient(apiKey), items, {
      region,
      age: 'unspecified',
      stance: 'unspecified',
      gender: 'unspecified',
    });
    if (failures.length > 0 && stories.length === 0) {
      recentFailures.set(key, true);
      return failures[0];
    }
    const made: Today = {
      stories: stories.map(({ index, fact, relevance }) => ({ item: candidates[index], fact, relevance })),
      frontPage: frontPage.map(index => candidates[index].id),
    };
    localCache.set(key, made);
    await todayCache.set(key, made);
    return made;
  } catch (error) {
    console.error(`Today failed for ${region}:`, error);
    recentFailures.set(key, true);
    return anthropicErrorResponse(error);
  }
}

export async function POST(request: Request): Promise<Response> {
  const rateLimit = rateLimiter.check(getClientIp(request));
  if (rateLimit.limited) {
    return Response.json(
      { error: 'Too many requests. Please try again shortly.' },
      { status: 429, headers: { 'Retry-After': String(rateLimit.retryAfterSeconds) } }
    );
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return Response.json({ error: 'AI explanations are not configured on this server.' }, { status: 503 });
  }

  let body: { region?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid request body.' }, { status: 400 });
  }
  if (typeof body?.region !== 'string' || !Object.hasOwn(REGION_LABELS, body.region)) {
    return Response.json({ error: 'A known region is required.' }, { status: 400 });
  }
  const region = body.region as Region;

  const key = `${PICK_VERSION}::${region}::${editionDate(region, new Date())}`;
  const ready = localCache.get(key);
  if (ready) return Response.json(ready);
  if (recentFailures.get(key)) return unavailable();

  let making = inFlight.get(key);
  if (!making) {
    making = makeToday(key, region, apiKey).finally(() => inFlight.delete(key));
    inFlight.set(key, making);
  }
  const result = await making;
  // A Response body can be read once, so waiting readers each get their own.
  return result instanceof Response ? unavailable() : Response.json(result);
}
