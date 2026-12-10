import { Region } from '@/constants/newsConfig';
import { NewsItem } from '@/types/news';
import { isCityStory } from '@/utils/localStories';
import { pickTopStories } from '@/utils/topStories';

const MAX_LOCAL = 20;
const MAX_NATIONAL = 4;
const MAX_LOCAL_AGE_MS = 72 * 60 * 60 * 1000;

// What "What affects you today" and the front page get to choose from: the last three days of
// the reader's city, plus the biggest national stories.
export function pickTodayCandidates(
  items: NewsItem[],
  related: Map<string, NewsItem[]>,
  region: Region | 'unspecified',
  now: number = Date.now()
): NewsItem[] {
  const local = items
    .filter(item => isCityStory(item, region, now) && now - item.publishedAt.getTime() <= MAX_LOCAL_AGE_MS)
    .slice(0, MAX_LOCAL);
  const others = items.filter(item => !isCityStory(item, region, now));
  return [...local, ...pickTopStories(others, related, MAX_NATIONAL, local, now)];
}
