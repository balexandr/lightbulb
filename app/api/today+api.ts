import Anthropic from '@anthropic-ai/sdk';

import { PreferenceBucket } from '@/services/preferencesService';
import { getClientIp } from '@/utils/clientIp';
import { RateLimiter } from '@/utils/rateLimiter';
import { createSharedCache } from '@/utils/sharedCache';
import { anthropicErrorResponse, articleCacheKey, IlluminateRequestItem, normalizeItem } from '@/utils/storyExplainer';
import { findAffecting, MAX_CANDIDATES, PICK_VERSION, TodayStory } from '@/utils/todayPicker';

// "What affects you today": reads the reader's local and top stories and
// returns the few that actually touch their life (utils/todayPicker.ts).
//
// Free for everyone and never metered: it's the reason to open the app.
// The app asks a few times a day at most, so the limit is tight.
const RATE_LIMIT_MAX_REQUESTS = 10;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const rateLimiter = new RateLimiter(RATE_LIMIT_MAX_REQUESTS, RATE_LIMIT_WINDOW_MS);

// Keyed by the exact stories, so one client can't plant an answer for
// another.
const todayCache = createSharedCache<TodayStory[]>('today:', 24 * 60 * 60 * 1000, 500);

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

  let body: { items?: IlluminateRequestItem[]; bucket?: Partial<PreferenceBucket> };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid request body.' }, { status: 400 });
  }
  if (!Array.isArray(body?.items) || body.items.length === 0 || body.items.length > MAX_CANDIDATES) {
    return Response.json({ error: `items must hold 1 to ${MAX_CANDIDATES} stories.` }, { status: 400 });
  }
  if (body.items.some(item => typeof item?.title !== 'string' || !item.title || typeof item?.source?.name !== 'string' || !item.source.name)) {
    return Response.json({ error: 'Every item requires a title and source.name.' }, { status: 400 });
  }
  // Only city and age are used - never political leaning or gender, even
  // if sent: this runs without the reader tapping anything.
  const bucket: PreferenceBucket = {
    age: body.bucket?.age ?? 'unspecified',
    region: body.bucket?.region ?? 'unspecified',
    stance: 'unspecified',
    gender: 'unspecified',
  };
  if (bucket.region === 'unspecified') {
    return Response.json({ error: 'A region is required.' }, { status: 400 });
  }

  const items = body.items.map(normalizeItem);
  const cacheKey = `${PICK_VERSION}::${items.map(articleCacheKey).join('-')}::${bucket.region}::${bucket.age}`;
  const cached = await todayCache.get(cacheKey);
  if (cached) {
    return Response.json({ stories: cached });
  }

  const anthropic = new Anthropic({ apiKey });
  try {
    const { stories, failures } = await findAffecting(anthropic, items, bucket);
    if (failures.length > 0 && stories.length === 0) {
      return failures[0];
    }
    if (failures.length === 0) {
      await todayCache.set(cacheKey, stories);
    }
    return Response.json({ stories });
  } catch (error) {
    return anthropicErrorResponse(error);
  }
}
