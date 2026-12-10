import AsyncStorage from '@react-native-async-storage/async-storage';

import { Deadline, FactLayer, NewsItem, RelevanceLayer } from '@/types/news';
import { logger } from '@/utils/logger';
import { getApiBaseUrl } from '@/utils/networkUtils';

import { aiService } from './aiService';
import { cacheService } from './cacheService';
import { PreferenceBucket } from './preferencesService';

export interface TodayStory {
  item: NewsItem;
  impact: string;
  deadline?: Deadline;
}

interface StoredToday {
  key: string;
  savedAt: number;
  stories: TodayStory[];
}

const STORAGE_KEY = '@lightbulb_today';
// Each refresh costs real money, and a reader's day doesn't change faster
// than this.
const MAX_AGE_MS = 8 * 60 * 60 * 1000;

// Only city and age go to the server here - it runs without a tap, so the
// more sensitive preferences stay on the phone.
function todayBucket(bucket: PreferenceBucket): PreferenceBucket {
  return { age: bucket.age, region: bucket.region, stance: 'unspecified', gender: 'unspecified' };
}

class TodayService {
  // The stories that touch this reader today, or null if it couldn't be
  // worked out. An empty list is a real answer: nothing big today.
  async getToday(candidates: NewsItem[], related: Map<string, NewsItem[]>, readerBucket: PreferenceBucket): Promise<TodayStory[] | null> {
    const bucket = todayBucket(readerBucket);
    const key = `${bucket.region}|${bucket.age}`;
    try {
      const saved = await this.load(key);
      if (saved) return saved;

      const response = await fetch(`${getApiBaseUrl()}/api/today`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: candidates.map(item => aiService.buildRequestItem(item, related.get(item.id) ?? [])),
          bucket: { age: bucket.age, region: bucket.region },
        }),
      });
      if (!response.ok) throw new Error(`Today request failed (${response.status})`);
      const body: { stories: { index: number; fact: FactLayer; relevance: RelevanceLayer }[] } = await response.json();

      const stories: TodayStory[] = [];
      for (const { index, fact, relevance } of body.stories) {
        const item = candidates[index];
        if (!item) continue;
        stories.push({ item, impact: relevance.impact, ...(fact.deadline ? { deadline: fact.deadline } : {}) });
        // So tapping it opens instantly and doesn't use up a free
        // explanation.
        await cacheService.setFact(item, fact);
        await cacheService.setRelevance(item, bucket, relevance);
      }
      const toStore: StoredToday = { key, savedAt: Date.now(), stories };
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(toStore));
      return stories;
    } catch (error: any) {
      logger.info('Could not load what affects you today:', error?.message);
      return null;
    }
  }

  private async load(key: string): Promise<TodayStory[] | null> {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const stored: StoredToday = JSON.parse(raw);
    const sameDay = new Date(stored.savedAt).toDateString() === new Date().toDateString();
    if (stored.key !== key || !sameDay || Date.now() - stored.savedAt > MAX_AGE_MS) return null;
    return stored.stories.map(story => ({ ...story, item: { ...story.item, publishedAt: new Date(story.item.publishedAt) } }));
  }
}

export const todayService = new TodayService();
