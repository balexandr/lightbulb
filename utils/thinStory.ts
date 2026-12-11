import { NewsItem } from '@/types/news';

// About two sentences.
const ENOUGH_TO_EXPLAIN = 200;

// A sports story whose outlet shares so little that AI could only repeat
// it, so it isn't asked.
export function isThinStory(item: NewsItem, related: NewsItem[] = []): boolean {
  if (!item.team || item.story) return false;
  const known = [item, ...related.filter(r => r.source.name !== item.source.name)];
  return known.reduce((total, { description }) => total + (description?.length ?? 0), 0) < ENOUGH_TO_EXPLAIN;
}
