import { NewsItem } from '@/types/news';
import { isFullTextHost } from '@/utils/fullTextHosts';

// How much the outlets must tell us, in letters, or the AI could only
// repeat the headline. News gets by on a good sentence, because it can
// also say what it means for the reader.
const ENOUGH = { news: 120, sports: 200 };

// Not stories.
const NOTHING_TO_EXPLAIN = /\b(?:newscast|quiz|crossword)\b/i;

// Whether there's enough to go on for an explanation worth opening.
export function canIlluminate(item: NewsItem, related: NewsItem[] = []): boolean {
  if (NOTHING_TO_EXPLAIN.test(item.title)) return false;
  if (item.story || isFullTextHost(item.url)) return true;
  const sources = [item, ...related.filter(r => r.source.name !== item.source.name)];
  const told = sources.reduce((total, { description }) => total + (description?.length ?? 0), 0);
  return told >= (item.team ? ENOUGH.sports : ENOUGH.news);
}
