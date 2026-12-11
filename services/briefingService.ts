import { cacheService } from '@/services/cacheService';
import { PreferenceBucket } from '@/services/preferencesService';
import { NewsItem } from '@/types/news';
import { getApiBaseUrl } from '@/utils/networkUtils';
import { paywallErrorFrom } from '@/utils/paywallError';

import { purchasesService } from './purchasesService';

export interface Briefing {
  script: string;
  // The script as sounds for the Kokoro voice (utils/voiceTokens.ts).
  voiceTokens?: number[][];
}

class BriefingService {
  // Reuses whatever fact summaries are already cached client-side (from
  // prior Illuminate taps) so the server doesn't re-derive facts for
  // stories the user has already looked at (§17.3).
  async getBriefing(items: NewsItem[], bucket: PreferenceBucket): Promise<Briefing> {
    const requestItems = await Promise.all(
      items.map(async item => {
        const fact = await cacheService.getFact(item);
        return {
          title: item.title,
          source: { name: item.source.name },
          domain: item.domain,
          cachedSummary: fact?.summary,
        };
      })
    );

    const authHeaders = await purchasesService.getRequestHeaders();
    const response = await fetch(`${getApiBaseUrl()}/api/briefing`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({ items: requestItems, bucket }),
    });

    const paywallError = await paywallErrorFrom(response);
    if (paywallError) {
      throw paywallError;
    }
    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}));
      throw new Error(errorBody.error ?? `Briefing request failed (${response.status})`);
    }

    return response.json();
  }
}

export const briefingService = new BriefingService();
