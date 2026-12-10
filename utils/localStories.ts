import { feedServesRegion, Region } from '@/constants/newsConfig';
import { NewsItem } from '@/types/news';
import { findFeedConfig } from '@/utils/sourceTrust';

export const LOCAL_STORIES_COUNT = 5;
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
// Radio/TV program pages and hourly newscasts (WHYY posts several a day)
// aren't stories and would otherwise fill the section.
const PROGRAM_TITLE = /\bnewscast\b/i;
const PROGRAM_URL = /\/(episodes?|podcasts?)\//i;

// A recent, real story from one of the reader's own city's outlets.
export function isCityStory(item: NewsItem, region: Region | 'unspecified', now: number = Date.now()): boolean {
  const feed = findFeedConfig(item.source.name);
  return (
    !!feed &&
    feedServesRegion(feed, region) &&
    now - item.publishedAt.getTime() <= MAX_AGE_MS &&
    !PROGRAM_TITLE.test(item.title) &&
    !PROGRAM_URL.test(item.url)
  );
}

// The reader's own city's latest stories, pulled out for the section at
// the top of the feed. Everything else stays in `rest`, in order, so a
// story never shows twice and none is dropped.
export function splitLocalStories(
  items: NewsItem[],
  region: Region | 'unspecified',
  now: number = Date.now()
): { local: NewsItem[]; rest: NewsItem[] } {
  const local = items
    .filter(item => isCityStory(item, region, now))
    .slice(0, LOCAL_STORIES_COUNT);
  const localIds = new Set(local.map(item => item.id));
  return { local, rest: items.filter(item => !localIds.has(item.id)) };
}
