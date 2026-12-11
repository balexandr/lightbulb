import { AIExplanation, FactLayer, NewsItem, RelevanceLayer, Side } from '@/types/news';
import { isFullTextHost } from '@/utils/fullTextHosts';
import { logger } from '@/utils/logger';
import { getApiBaseUrl } from '@/utils/networkUtils';
import { paywallErrorFrom } from '@/utils/paywallError';
import { isThinStory } from '@/utils/thinStory';

import { aiConsentService, NOTHING_SHARED } from './aiConsentService';
import { cacheService } from './cacheService';
import { PreferenceBucket, preferencesService } from './preferencesService';
import { purchasesService } from './purchasesService';

// The server keeps at most 4 (picked deterministically); a few extra
// gives it the choice without bloating the request.
const MAX_RELATED_SENT = 8;

interface IlluminateResponseBody {
  fact?: FactLayer;
  relevance?: RelevanceLayer | null;
  sides?: Side[] | null;
  sidesLocked?: boolean;
}

class AIService {
  // The item shape and request plumbing every /api/illuminate call shares
  // - explainNews and peekRelevance differ only in which flags/fields they
  // set, not in how the request gets built or sent. todayService sends the
  // same item shape.
  buildRequestItem(item: NewsItem, related: NewsItem[] = []) {
    const otherOutlets = related.filter(r => r.source.name !== item.source.name).slice(0, MAX_RELATED_SENT);
    return {
      title: item.title,
      domain: item.domain,
      source: { name: item.source.name },
      ...(item.description ? { description: item.description } : {}),
      ...(item.story ? { story: item.story } : {}),
      // Only for outlets that allow AI to read the full story (the server
      // re-checks; see utils/articleText.ts). Everything else stays
      // headline + summary, and no URL is sent.
      ...(isFullTextHost(item.url) ? { url: item.url } : {}),
      // Other outlets' headline + summary for the same story (Compare
      // Coverage's grouping) - more facts than one outlet's summary gives.
      ...(otherOutlets.length
        ? {
            related: otherOutlets.map(r => ({
              title: r.title,
              source: { name: r.source.name },
              ...(r.description ? { description: r.description } : {}),
            })),
          }
        : {}),
    };
  }

  // The user id header lets the server meter the free tier and look up
  // Pro status (utils/aiAccess.ts) - an anonymous RevenueCat/install id,
  // never anything identifying.
  private async postIlluminate(body: Record<string, unknown>): Promise<Response> {
    const authHeaders = await purchasesService.getRequestHeaders();
    return fetch(`${getApiBaseUrl()}/api/illuminate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify(body),
    });
  }

  async explainNews(item: NewsItem, related: NewsItem[] = []): Promise<AIExplanation> {
    if (isThinStory(item, related)) return { summary: item.description ?? '', impact: '', basis: 'blurb' };
    // A sports story is explained for its team, with nothing about the
    // reader.
    const ownBucket = item.team ? NOTHING_SHARED : preferencesService.getPreferenceBucket(await preferencesService.getPreferences());
    // The only one that may leave the phone.
    const bucket = await aiConsentService.sharedBucket(ownBucket);

    logger.debug('Checking cache for', item.url);
    const [own, shared, cachedSides] = await Promise.all([
      cacheService.getExplanation(item, ownBucket),
      cacheService.getExplanation(item, bucket),
      cacheService.getSides(item),
    ]);
    // One already on the phone (from "What affects you today") is fine to
    // show either way.
    const { fact: cachedFact, relevance: cachedRelevance } = own.fact && own.relevance ? own : shared;

    if (cachedFact && (cachedRelevance || item.team)) {
      logger.success('Using cached explanation');
      const explanation: AIExplanation = { ...cachedFact, ...(cachedRelevance ?? { impact: '' }) };
      return cachedSides ? { ...explanation, sides: cachedSides } : explanation;
    }

    const needFact = !cachedFact;
    // A sports story's one answer says what it means, too.
    const needRelevance = !cachedRelevance && !item.team;
    logger.info(`Cache ${needFact ? 'miss' : 'hit'} on fact, ${needRelevance ? 'miss' : 'hit'} on relevance - requesting only what's missing`);

    // Any failure is thrown, and the screen says so. Never fill in with
    // made-up text: it would read as a real explanation.
    const response = await this.postIlluminate({
      item: this.buildRequestItem(item, related),
      bucket,
      needFact,
      needRelevance,
      ...(item.team ? { team: item.team } : {}),
    });

    const paywallError = await paywallErrorFrom(response);
    if (paywallError) {
      throw paywallError;
    }
    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}));
      throw new Error(errorBody.error ?? `Illuminate request failed (${response.status})`);
    }

    const result: IlluminateResponseBody = await response.json();
    const fact = result.fact ?? cachedFact;
    const relevance = result.relevance ?? cachedRelevance ?? (item.team ? { impact: '' } : null);

    if (!fact || !relevance) {
      throw new Error('Illuminate response was missing a layer that should have been present.');
    }

    if (result.fact) {
      await cacheService.setFact(item, result.fact);
    }
    if (result.relevance) {
      await cacheService.setRelevance(item, bucket, result.relevance);
    }

    logger.success('Generated and cached new explanation');
    return { ...fact, ...relevance, ...(cachedSides ? { sides: cachedSides } : {}) };
  }

  // Sides are cached on the device only when actually received - a locked
  // answer isn't, so the section appears right after the reader goes Pro.
  private async sidesFrom(item: NewsItem, result: IlluminateResponseBody): Promise<Pick<AIExplanation, 'sides' | 'sidesLocked'>> {
    if (Array.isArray(result.sides)) {
      await cacheService.setSides(item, result.sides);
      return { sides: result.sides };
    }
    return result.sidesLocked ? { sidesLocked: true } : {};
  }

  // Asked for after the explanation is on screen, so the reader doesn't
  // wait for it. Never metered server-side, and a failure just leaves the
  // section out.
  async getSides(item: NewsItem, related: NewsItem[] = []): Promise<Pick<AIExplanation, 'sides' | 'sidesLocked'>> {
    try {
      const response = await this.postIlluminate({ item: this.buildRequestItem(item, related), needFact: false, needRelevance: false, needSides: true });
      if (!response.ok) return {};
      return await this.sidesFrom(item, await response.json());
    } catch (error: any) {
      logger.info('Sides request failed:', error?.message);
      return {};
    }
  }

  // §19.1 "See It As"/"compare to the generic version": looks up whether
  // THIS exact article/bucket pair already has a cached relevance layer -
  // from this device's own past taps, or (via the server's shared cache)
  // from any other reader's - without ever generating one. Guaranteed to
  // add zero marginal Claude spend: the device-local check is a pure
  // AsyncStorage read, and the server request sets `relevanceLookupOnly`,
  // which app/api/illuminate+api.ts enforces server-side (a cache miss
  // there returns null, full stop - it never falls through to a Claude
  // call, so a bug or change in this client code can't accidentally turn
  // a "peek" into a paid generation). Returns null on a miss, an error,
  // or offline.
  async peekRelevance(item: NewsItem, bucket: PreferenceBucket, related: NewsItem[] = []): Promise<RelevanceLayer | null> {
    const local = await cacheService.getRelevance(item, bucket);
    if (local) {
      return local;
    }

    try {
      const response = await this.postIlluminate({
        item: this.buildRequestItem(item, related),
        bucket,
        needFact: false,
        needRelevance: true,
        relevanceLookupOnly: true,
      });

      if (!response.ok) {
        return null;
      }

      const result: IlluminateResponseBody = await response.json();
      if (!result.relevance) {
        return null;
      }

      // Worth caching locally even though this device didn't generate it -
      // still a pure cache write, no additional Claude spend, and it means
      // the next time this device peeks the same lens it's instant and
      // fully offline-capable.
      await cacheService.setRelevance(item, bucket, result.relevance);
      return result.relevance;
    } catch (error: any) {
      logger.info('peekRelevance failed, treating as "not cached":', error.message);
      return null;
    }
  }
}

export const aiService = new AIService();
