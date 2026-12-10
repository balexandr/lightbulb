import { feedServesRegion, isLocalFeed, Region, RSS_FEEDS } from '@/constants/newsConfig';
import { rssParser } from '@/services/parsers/rssParser';
import { NewsItem } from '@/types/news';
import { isLikelySpanish } from '@/utils/language';

const TIMEOUT_MS = 10_000;
// National outlets the alert can draw from. The rest of the app's list is
// tech and world news, which never makes an alert.
const NATIONAL_SOURCES = ['NPR', 'BBC', 'NYTimes', 'The Guardian'];

// The server's own copy of a city's feed, for when no app is asking.
// newsService can't run here: it's built on phone storage.
export async function fetchCityNews(region: Region): Promise<NewsItem[]> {
  const feeds = RSS_FEEDS.filter(feed => (isLocalFeed(feed) ? feedServesRegion(feed, region) : NATIONAL_SOURCES.includes(feed.name)));
  const results = await Promise.allSettled(
    feeds.map(async feed => {
      const response = await fetch(feed.url, {
        headers: { 'User-Agent': 'Lightbulb News App/1.0', Accept: 'application/rss+xml, application/xml, text/xml, */*' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`${feed.name} returned ${response.status}`);
      return rssParser.parseFeed(await response.text(), feed);
    })
  );
  results.forEach((result, i) => {
    if (result.status === 'rejected') console.error(`Alert feed ${feeds[i].name} failed:`, result.reason?.message ?? result.reason);
  });

  const seen = new Set<string>();
  return results
    .flatMap(result => (result.status === 'fulfilled' ? result.value : []))
    .filter(item => {
      if (seen.has(item.url) || isLikelySpanish(`${item.title} ${item.description ?? ''}`)) return false;
      seen.add(item.url);
      return true;
    })
    .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime());
}
