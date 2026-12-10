import Anthropic from '@anthropic-ai/sdk';
import { createHash, timingSafeEqual } from 'crypto';

import { Region, REGION_LABELS } from '@/constants/newsConfig';
import { createAiClient } from '@/utils/aiBudget';
import { AlertStore, alertSecret, getAlertStore } from '@/utils/alertStore';
import { sendPush } from '@/utils/expoPush';
import { citiesInTheMorning } from '@/utils/regionTime';
import { fetchCityNews } from '@/utils/serverNews';
import { normalizeItem } from '@/utils/storyExplainer';
import { buildRelatedArticlesIndex } from '@/utils/storyClustering';
import { pickTodayCandidates } from '@/utils/todayCandidates';
import { findAffecting } from '@/utils/todayPicker';

// The morning alert. A scheduler (.github/workflows/morning-alert.yml)
// calls this hourly; each city where it's morning gets at most one alert a
// day, about one story that plainly affects people there. Nothing worth
// it, no alert.

// An interruption has to be news.
const MAX_STORY_AGE_MS = 36 * 60 * 60 * 1000;

type CityResult = 'sent' | 'nothing' | 'already' | 'failed';

async function alertCity(anthropic: Anthropic, store: AlertStore, region: Region, date: string, tokens: string[]): Promise<CityResult> {
  if (!(await store.claimDay(region, date))) return 'already';
  let pushing = false;
  try {
    const alreadySent = new Set(await store.alerted(region));
    const news = await fetchCityNews(region);
    // Every feed down is a failure to retry, not a quiet day.
    if (news.length === 0) throw new Error('no news loaded');
    const fresh = news.filter(item => !alreadySent.has(item.url) && Date.now() - item.publishedAt.getTime() <= MAX_STORY_AGE_MS);
    const candidates = pickTodayCandidates(fresh, buildRelatedArticlesIndex(fresh), region);
    const items = candidates.map(item =>
      normalizeItem({ title: item.title, domain: item.domain, source: { name: item.source.name }, description: item.description, url: item.url })
    );
    if (items.length === 0) return 'nothing';
    const { stories, failures } = await findAffecting(anthropic, items, { region, age: 'unspecified', stance: 'unspecified', gender: 'unspecified' });
    const best = stories.find(story => story.relevance.level === 'direct');
    if (!best) {
      if (failures.length > 0) throw new Error('some stories could not be read');
      return 'nothing';
    }
    const url = candidates[best.index].url;
    // Before sending, so a crash after can't repeat it.
    await store.markAlerted(region, url);
    pushing = true;
    const { sent, gone } = await sendPush(tokens, {
      title: `${REGION_LABELS[region].replace(/^the /, '')}: what affects you today`,
      body: best.relevance.impact,
      data: { url },
    });
    await store.unsubscribe(gone);
    console.info(`Morning alert: ${region} sent to ${sent} of ${tokens.length}`);
    return sent > 0 ? 'sent' : 'failed';
  } catch (error) {
    console.error(`Morning alert failed for ${region}:`, error);
    // If nothing has gone out, the next hourly run may try again.
    if (!pushing) await store.releaseDay(region, date).catch(() => {});
    return 'failed';
  }
}

function secretMatches(request: Request, secret: string): boolean {
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(request.headers.get('authorization') ?? ''), digest(`Bearer ${secret}`));
}

export async function POST(request: Request): Promise<Response> {
  const secret = alertSecret();
  const store = getAlertStore();
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!secret || !store || !apiKey) {
    return Response.json({ error: 'Alerts are not set up on this server.' }, { status: 503 });
  }
  if (!secretMatches(request, secret)) {
    return Response.json({ error: 'Not allowed.' }, { status: 401 });
  }

  try {
    const anthropic = createAiClient(apiKey);
    const subscribers = await store.subscribers();
    const results: Record<string, CityResult> = {};
    for (const { region, date } of citiesInTheMorning(new Date())) {
      const tokens = subscribers.get(region);
      // No one to tell, so no money spent finding out.
      if (!tokens?.length) continue;
      results[region] = await alertCity(anthropic, store, region, date, tokens);
    }
    return Response.json({ results });
  } catch (error) {
    console.error('Morning alert run failed:', error);
    return Response.json({ error: 'Alert run failed.' }, { status: 502 });
  }
}
