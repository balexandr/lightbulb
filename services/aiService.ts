import { AIExplanation, FactLayer, NewsItem, RelevanceLayer } from '@/types/news';
import { logger } from '@/utils/logger';
import { getApiBaseUrl } from '@/utils/networkUtils';
import { isPaywallError, paywallErrorFrom } from '@/utils/paywallError';

import { cacheService } from './cacheService';
import { PreferenceBucket, preferencesService } from './preferencesService';
import { purchasesService } from './purchasesService';

interface IlluminateResponseBody {
  fact?: FactLayer;
  relevance?: RelevanceLayer | null;
}

class AIService {
  // The item shape and request plumbing every /api/illuminate call shares
  // - explainNews and peekRelevance differ only in which flags/fields they
  // set, not in how the request gets built or sent.
  private buildRequestItem(item: NewsItem) {
    return {
      title: item.title,
      domain: item.domain,
      source: { name: item.source.name },
      ...(item.description ? { description: item.description } : {}),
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

  async explainNews(item: NewsItem): Promise<AIExplanation> {
    const preferences = await preferencesService.getPreferences();
    const bucket = preferencesService.getPreferenceBucket(preferences);

    logger.debug('Checking cache for', item.url);
    const { fact: cachedFact, relevance: cachedRelevance } = await cacheService.getExplanation(item, bucket);

    if (cachedFact && cachedRelevance) {
      logger.success('Using cached explanation');
      return { ...cachedFact, ...cachedRelevance };
    }

    const needFact = !cachedFact;
    const needRelevance = !cachedRelevance;
    logger.info(`Cache ${needFact ? 'miss' : 'hit'} on fact, ${needRelevance ? 'miss' : 'hit'} on relevance - requesting only what's missing`);

    try {
      const response = await this.postIlluminate({
        item: this.buildRequestItem(item),
        bucket,
        needFact,
        needRelevance,
        // Lets the server build the relevance prompt's context without
        // regenerating a fact it doesn't need to (§15.5).
        factSummary: cachedFact?.summary,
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
      const relevance = result.relevance ?? cachedRelevance;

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
      return { ...fact, ...relevance };
    } catch (error: any) {
      // Out of free uses is not a failure to paper over - the caller shows
      // the paywall, so a placeholder explanation must not mask it.
      if (isPaywallError(error)) {
        throw error;
      }
      // Deliberately not cached: this fires on any failure, including a
      // transient one (a momentary 502, a dropped connection). Caching it
      // would serve this placeholder boilerplate to every subsequent
      // reader of this article/bucket for the cache's full TTL, silently,
      // long after the real API recovered.
      logger.info('Falling back to mock explanation:', error.message);
      return this.getMockExplanation(item);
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
  // or offline - deliberately no mock-explanation fallback here, since a
  // fabricated placeholder would misrepresent itself as another reader's
  // real cached view.
  async peekRelevance(item: NewsItem, bucket: PreferenceBucket): Promise<RelevanceLayer | null> {
    const local = await cacheService.getRelevance(item, bucket);
    if (local) {
      return local;
    }

    try {
      const response = await this.postIlluminate({
        item: this.buildRequestItem(item),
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

  // Source credibility is no longer part of this mock (or the real
  // response) - IlluminateModal renders the static SourceTrustInfo
  // checklist directly from constants/newsConfig.ts by source name
  // instead, same as the live path.
  private getMockExplanation(item: NewsItem): AIExplanation {
    return {
      summary: `This is a developing story about "${item.title}". The article discusses recent events and their immediate implications for the affected parties and broader community.`,
      impact: `This story is significant because it represents ongoing trends in ${item.domain || 'current events'}, with potential short-term effects on stakeholders and possible longer-term changes in policy or public perception.`,
    };
  }
}

export const aiService = new AIService();
