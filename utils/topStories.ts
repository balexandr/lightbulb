import { NewsItem } from '@/types/news';
import { isOwnRepeat } from '@/utils/storyClustering';

const MAX_AGE_MS = 24 * 60 * 60 * 1000;

// Picks the "Top Stories": the stories the most outlets are covering,
// newest first on a tie, one card per story, even from one outlet. Anything left to fill is the
// latest from a news outlet.
// `items` is the feed in order; `related` is buildRelatedArticlesIndex's;
// `alreadyShown` (the local section) is never repeated here.
export function pickTopStories(
  items: NewsItem[],
  related: Map<string, NewsItem[]>,
  count: number,
  alreadyShown: NewsItem[] = [],
  now: number = Date.now()
): NewsItem[] {
  const covered = new Set<string>();
  const cover = (item: NewsItem) => {
    covered.add(item.id);
    related.get(item.id)?.forEach(other => covered.add(other.id));
  };
  const take = (candidates: NewsItem[], picked: NewsItem[]) => {
    for (const item of candidates) {
      if (picked.length >= count) break;
      if (covered.has(item.id) || [...alreadyShown, ...picked].some(other => isOwnRepeat(item, other))) continue;
      cover(item);
      picked.push(item);
    }
    return picked;
  };

  alreadyShown.forEach(cover);
  const outletCount = (item: NewsItem) => related.get(item.id)?.length ?? 0;
  const widelyCovered = items
    .filter(item => outletCount(item) > 0 && now - item.publishedAt.getTime() <= MAX_AGE_MS)
    .sort((a, b) => outletCount(b) - outletCount(a));
  const fromNewsOutlets = items.filter(item => item.source.type === 'rss');

  const picked = take(widelyCovered, []);
  take(fromNewsOutlets, picked);
  return take(items, picked);
}
