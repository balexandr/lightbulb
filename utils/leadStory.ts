import { NewsItem } from '@/types/news';

const MAX_AGE_MS = 36 * 60 * 60 * 1000;
const COVERED_MAX_AGE_MS = 24 * 60 * 60 * 1000;
// Billy Penn belongs to WHYY, so both running a story is one newsroom.
const SAME_NEWSROOM: Record<string, string> = { 'Billy Penn': 'WHYY' };

function newsroomCount(item: NewsItem, others: NewsItem[]): number {
  return new Set([item, ...others].map(({ source }) => SAME_NEWSROOM[source.name] ?? source.name)).size;
}
// Headlines that are never the day's big story.
const SOFT_NEWS = /\b(things to do|what to do|where to (eat|drink|go|watch|shop)|this weekend|weekend guide|gift guide|holiday (lights|markets?|guide|events?)|best (of|places|bars|restaurants)|recipes?|photos?:|review:|restaurants?|bars?|brewery|museums?|galler(y|ies)|concerts?|festivals?|musicals?|movies?|film|podcast|newsletter|quiz|crossword|horoscope|cafés?|cafe|eagles|phillies|sixers|flyers|football|basketball|baseball|soccer|hockey)\b/i;

// The story that gets the big picture at the top of a section: the
// biggest one, never just the latest. Anything two or more newsrooms are
// covering comes first (most newsrooms wins): that's free, and catches big
// news that breaks after the day's AI ranking. Then `frontPage`, that
// ranking (ids, biggest first; see utils/todayPicker.ts). Until it's in,
// the newest real news.
export function pickLead(
  items: NewsItem[],
  frontPage: string[],
  related: Map<string, NewsItem[]>,
  // Already shown above, with the same photo.
  shownAbove: string[] = [],
  now: number = Date.now()
): NewsItem | undefined {
  const fresh = items.filter(item => !shownAbove.includes(item.id));
  const hardNews = fresh.filter(item => !SOFT_NEWS.test(item.title));
  const rank = (item: NewsItem) => (frontPage.includes(item.id) ? frontPage.indexOf(item.id) : frontPage.length);
  const covered = hardNews
    .filter(item => now - item.publishedAt.getTime() <= COVERED_MAX_AGE_MS)
    .map(item => ({ item, newsrooms: newsroomCount(item, related.get(item.id) ?? []) }))
    .filter(({ newsrooms }) => newsrooms >= 2)
    .sort((x, y) => y.newsrooms - x.newsrooms || rank(x.item) - rank(y.item));
  if (covered.length > 0) return covered[0].item;

  const ranked = frontPage.map(id => fresh.find(item => item.id === id)).find(Boolean);
  if (ranked) return ranked;

  const recent = hardNews.filter(item => now - item.publishedAt.getTime() <= MAX_AGE_MS);
  return recent[0] ?? hardNews[0] ?? fresh[0] ?? items[0];
}

export function moveToFront(items: NewsItem[], lead: NewsItem | undefined): NewsItem[] {
  return lead ? [lead, ...items.filter(item => item.id !== lead.id)] : items;
}
