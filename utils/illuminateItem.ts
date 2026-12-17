import { NewsItem } from '@/types/news';
import { isFullTextHost } from '@/utils/fullTextHosts';

const MAX_RELATED_SENT = 8;

// What Illuminate is told about a story, built the same way by the app and
// by the server's Today and morning alert, so one story is one cache entry
// (and one bill) wherever it's read.
export function illuminateItem(item: NewsItem, related: NewsItem[] = []) {
  const otherOutlets = related.filter(r => r.source.name !== item.source.name).slice(0, MAX_RELATED_SENT);
  return {
    title: item.title,
    domain: item.domain,
    source: { name: item.source.name },
    ...(item.description ? { description: item.description } : {}),
    ...(item.story ? { story: item.story } : {}),
    // Only for outlets that allow AI to read the full story (the server
    // re-checks; see utils/articleText.ts). Everything else stays
    // headline + summary, and no URL is sent.
    ...(isFullTextHost(item.url) ? { url: item.url } : {}),
    // Other outlets' headline + summary for the same story (Compare
    // Coverage's grouping) - more facts than one outlet's summary gives.
    ...(otherOutlets.length
      ? {
          related: otherOutlets.map(r => ({
            title: r.title,
            source: { name: r.source.name },
            ...(r.description ? { description: r.description } : {}),
          })),
        }
      : {}),
  };
}
