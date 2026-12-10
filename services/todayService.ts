import AsyncStorage from '@react-native-async-storage/async-storage';

import { Deadline, FactLayer, NewsItem, RelevanceLayer } from '@/types/news';
import { logger } from '@/utils/logger';
import { getApiBaseUrl } from '@/utils/networkUtils';

import { cacheService } from './cacheService';
import { bucketKey, PreferenceBucket } from './preferencesService';

export interface TodayStory {
  item: NewsItem;
  impact: string;
  deadline?: Deadline;
}

interface StoredToday {
  key: string;
  savedAt: number;
  stories: TodayStory[];
  // Ids of the city's biggest stories, biggest first.
  frontPage?: string[];
}

const STORAGE_KEY = '@lightbulb_today';
// The server makes one answer per city per day, so asking again is cheap.
const MAX_AGE_MS = 3 * 60 * 60 * 1000;

function reviveStories(stored: StoredToday): TodayStory[] {
  return stored.stories.map(story => ({ ...story, item: { ...story.item, publishedAt: new Date(story.item.publishedAt) } }));
}

class TodayService {
  // Asking again while one is on its way waits for that one.
  private pending = new Map<string, Promise<TodayStory[] | null>>();

  // The stories that touch this reader today, or null if it couldn't be
  // worked out. An empty list is a real answer: nothing big today.
  // Only the city is sent: this runs without a tap, so everything else
  // stays on the phone.
  async getToday(readerBucket: PreferenceBucket): Promise<TodayStory[] | null> {
    const asking = bucketKey(readerBucket);
    let pending = this.pending.get(asking);
    if (!pending) {
      pending = this.askToday(readerBucket).finally(() => this.pending.delete(asking));
      this.pending.set(asking, pending);
    }
    return pending;
  }

  private async askToday(readerBucket: PreferenceBucket): Promise<TodayStory[] | null> {
    const key = readerBucket.region;
    try {
      const saved = await this.load(key);
      if (saved) return reviveStories(saved);

      const response = await fetch(`${getApiBaseUrl()}/api/today`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ region: key }),
      });
      if (!response.ok) throw new Error(`Today request failed (${response.status})`);
      const body: { stories: { item: NewsItem; fact: FactLayer; relevance: RelevanceLayer }[]; frontPage?: string[] } = await response.json();

      const stories: TodayStory[] = [];
      for (const { item: sent, fact, relevance } of body.stories) {
        const item = { ...sent, publishedAt: new Date(sent.publishedAt) };
        stories.push({ item, impact: relevance.impact, ...(fact.deadline ? { deadline: fact.deadline } : {}) });
        // So tapping it opens instantly and doesn't use up a free
        // explanation.
        await cacheService.setFact(item, fact);
        await cacheService.setRelevance(item, readerBucket, relevance);
      }
      const toStore: StoredToday = { key, savedAt: Date.now(), stories, frontPage: body.frontPage ?? [] };
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(toStore));
      return stories;
    } catch (error: any) {
      logger.info('Could not load what affects you today:', error?.message);
      return null;
    }
  }

  // The city's biggest stories, from the same answer as getToday - empty
  // until that has one.
  async getFrontPage(readerBucket: PreferenceBucket): Promise<string[]> {
    try {
      return (await this.load(readerBucket.region))?.frontPage ?? [];
    } catch {
      return [];
    }
  }

  private async load(key: string): Promise<StoredToday | null> {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const stored: StoredToday = JSON.parse(raw);
    const sameDay = new Date(stored.savedAt).toDateString() === new Date().toDateString();
    if (stored.key !== key || !sameDay || Date.now() - stored.savedAt > MAX_AGE_MS) return null;
    return stored;
  }
}

export const todayService = new TodayService();
