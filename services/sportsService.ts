import AsyncStorage from '@react-native-async-storage/async-storage';

import { CACHE_CONFIG, Region } from '@/constants/newsConfig';
import { SportsFeed, sportsFeedsFor, teamsFor } from '@/constants/sports';
import { deduplicatePosts, newsService, sortPosts } from '@/services/newsService';
import { NewsItem } from '@/types/news';
import { isLikelySpanish } from '@/utils/language';
import { logger } from '@/utils/logger';
import { isSportsFiller } from '@/utils/sportsNews';

const CACHE_KEY = '@lightbulb_sports_news';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_PER_FEED = 12;
// How old a saved copy may be and still beat an empty page.
const SAVED_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;

interface SavedFeed {
  items: NewsItem[];
  timestamp: number;
}

function keepNews(feed: SportsFeed, region: Region | 'unspecified', items: NewsItem[]): NewsItem[] {
  const now = Date.now();
  const teams = teamsFor(region);
  return items
    .flatMap(item => {
      const team = feed.team ?? teams.find(t => t.keywords.test(item.title))?.name;
      return team ? [{ ...item, team }] : [];
    })
    // Round-up headlines list names ("Injury Notes: Doncic, Reaves"), so
    // keep one only if it's plainly about this team.
    .filter(item => !feed.roundups || !item.title.includes(':') || teams.some(t => t.name === item.team && t.keywords.test(item.title)))
    .filter(item => {
      const age = now - item.publishedAt.getTime();
      // Game-night posts are dated ahead of time.
      return age >= 0 && age < MAX_AGE_MS && !isSportsFiller(item.title) && !isLikelySpanish(item.title);
    })
    .slice(0, MAX_PER_FEED);
}

class SportsService {
  private async readSaved(): Promise<Record<string, SavedFeed>> {
    try {
      const saved = JSON.parse((await AsyncStorage.getItem(CACHE_KEY)) ?? '{}') as Record<string, SavedFeed>;
      for (const feed of Object.values(saved)) {
        feed.items = feed.items.map(item => ({ ...item, publishedAt: new Date(item.publishedAt) }));
      }
      return saved;
    } catch (error) {
      logger.error('Error reading saved sports:', error);
      return {};
    }
  }

  // Newest first. Empty only if nothing could be loaded at all.
  async getNews(region: Region | 'unspecified', hiddenTeams: string[] = [], { force = false }: { force?: boolean } = {}): Promise<NewsItem[]> {
    const saved = await this.readSaved();
    const now = Date.now();
    const wanted = teamsFor(region, hiddenTeams).map(team => team.name);
    const fresh: Record<string, SavedFeed> = {};
    await Promise.all(
      sportsFeedsFor(region, hiddenTeams).map(async feed => {
        const copy = saved[feed.name];
        const age = copy ? now - copy.timestamp : Infinity;
        if (copy && !force && age < CACHE_CONFIG.NEWS_DURATION) {
          fresh[feed.name] = copy;
          return;
        }
        try {
          fresh[feed.name] = { items: await newsService.fetchFeed(feed, items => keepNews(feed, region, items)), timestamp: now };
        } catch (error) {
          logger.error(`Failed to fetch ${feed.name}:`, error);
          if (copy && age < SAVED_MAX_AGE_MS) fresh[feed.name] = copy;
        }
      })
    );
    AsyncStorage.setItem(CACHE_KEY, JSON.stringify(fresh)).catch(error => logger.error('Error saving sports:', error));

    const items = Object.values(fresh)
      .flatMap(feed => feed.items)
      .filter(item => wanted.includes(item.team ?? ''));
    return sortPosts(deduplicatePosts(items));
  }
}

export const sportsService = new SportsService();
