import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';

import { CACHE_CONFIG, DEFAULT_FILTER_CONFIG, feedServesRegion, isLocalFeed, REDDIT_SUBREDDITS, Region, RSS_FEEDS, RSSFeedConfig, TRUSTED_NEWS_DOMAINS } from '@/constants/newsConfig';
import { featureFlagsService } from '@/services/featureFlagsService';
import { redditParser, RedditPostRaw } from '@/services/parsers/redditParser';
import { rssParser } from '@/services/parsers/rssParser';
import { FilterConfig, NewsItem } from '@/types/news';
import { isLikelySpanish } from '@/utils/language';
import { logger } from '@/utils/logger';
import { getFeedProxyUrl, getRequestHeaders } from '@/utils/networkUtils';
import { dropLiveBlogRepeats } from '@/utils/storyClustering';

export function deduplicatePosts(posts: NewsItem[]): NewsItem[] {
  const seen = new Map<string, NewsItem>();

  for (const post of posts) {
    const existing = seen.get(post.url);

    if (!existing) {
      // First time seeing this URL
      seen.set(post.url, post);
    } else {
      // Duplicate found - keep the one with higher score or from better source
      if (post.source.type === 'rss' && existing.source.type === 'reddit') {
        // Prefer RSS feeds over Reddit
        seen.set(post.url, post);
      } else if (post.source.type === 'reddit' && existing.source.type === 'reddit') {
        // Both Reddit - keep the one with higher score
        if ((post.score || 0) > (existing.score || 0)) {
          seen.set(post.url, post);
        }
      }
      // If existing is RSS and new is Reddit, keep existing (RSS preferred)
    }
  }

  const uniquePosts = dropLiveBlogRepeats(Array.from(seen.values()));
  const duplicateCount = posts.length - uniquePosts.length;

  if (duplicateCount > 0) {
    logger.info(`Removed ${duplicateCount} duplicate articles`);
  }

  return uniquePosts;
}

// National feeds plus the reader's own city's local ones - not every
// city's, which would be ~25 extra downloads a refresh for nothing.
export function feedsForRegion(region: Region | 'unspecified'): RSSFeedConfig[] {
  return RSS_FEEDS.filter(feed => !isLocalFeed(feed) || feedServesRegion(feed, region));
}

export function filterPosts(posts: NewsItem[], config: FilterConfig = DEFAULT_FILTER_CONFIG): NewsItem[] {
  return posts.filter(post => {
    if (post.source.type === 'rss') return !isLikelySpanish(`${post.title} ${post.description ?? ''}`);

    if (config.requireExternalLink && !post.url.startsWith('http')) {
      return false;
    }

    if (config.requireNewsDomain && post.domain) {
      const isNewsDomain = TRUSTED_NEWS_DOMAINS.some(domain =>
        post.domain?.includes(domain)
      );
      if (!isNewsDomain) return false;
    }

    const minScoreThreshold = config.minScore ?? DEFAULT_FILTER_CONFIG.minScore ?? 10;
    if (post.score !== undefined && post.score < minScoreThreshold) {
      return false;
    }

    return true;
  });
}

export function sortPosts(posts: NewsItem[]): NewsItem[] {
  return posts.sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime());
}

// The free CORS proxy web relies on (api.allorigins.win) is observed to be
// intermittently unreliable - sometimes a clean fast response, sometimes a
// Cloudflare 522 after ~20s. One retry with a fresh request meaningfully
// improves odds without ballooning worst-case latency too much, since a
// transient blip (as opposed to a sustained outage) is the common case.
async function axiosGetWithRetry(url: string, config: Parameters<typeof axios.get>[1], attempts = 2) {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await axios.get(url, config);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

// How old a saved edition may be and still beat an empty screen.
const SAVED_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;

// From the last edition, the stories of sources that didn't come back this
// time, so one bad refresh doesn't shrink the paper. Only recent ones, so a
// source that stays down fades out rather than freezing in place.
export function carriedOver(saved: NewsItem[], fresh: NewsItem[], now: number = Date.now()): NewsItem[] {
  const back = new Set(fresh.map(item => item.source.name));
  return saved.filter(item => !back.has(item.source.name) && now - item.publishedAt.getTime() <= SAVED_MAX_AGE_MS);
}

export class NewsService {
  // Set when the last load failed and gave back saved news instead: when
  // that news was saved.
  savedAt: Date | null = null;

  // `keep` picks the stories worth having, before any pictures are fetched.
  async fetchFeed(feed: RSSFeedConfig, keep: (items: NewsItem[]) => NewsItem[] = items => items): Promise<NewsItem[]> {
    const feedUrl = getFeedProxyUrl(feed.url);

    const response = await axiosGetWithRetry(feedUrl, {
      timeout: 10000,
      headers: getRequestHeaders(true),
    });

    const items = keep(rssParser.parseFeed(response.data, feed));

    // Resolve OG images for items that had no image in the RSS XML
    const itemsWithoutImages = items.filter(item => !item.imageUrl);
    if (itemsWithoutImages.length > 0) {
      logger.info(`Resolving OG images for ${itemsWithoutImages.length} ${feed.name} articles`);
      await this.resolveArticleImages(itemsWithoutImages);

      // Apply favicon fallback for any still unresolved
      const fallback = rssParser.getLargeFavicon(feed);
      for (const item of itemsWithoutImages) {
        if (!item.imageUrl) {
          item.imageUrl = fallback;
        }
      }
    }

    logger.success(`Fetched ${items.length} items from ${feed.name}`);
    return items;
  }

  // onSourceLoaded, when given, fires as soon as each individual feed
  // finishes (fetch + its own OG image resolution) rather than waiting for
  // every feed - lets the UI render fast sources immediately instead of
  // being held hostage by the slowest/failing one.
  private async fetchRSSNews(region: Region | 'unspecified', onSourceLoaded?: (items: NewsItem[]) => void): Promise<NewsItem[]> {
    const feeds = feedsForRegion(region);
    const results = await Promise.allSettled(
      feeds.map(async feed => {
        const items = await this.fetchFeed(feed);
        onSourceLoaded?.(items);
        return items;
      })
    );

    const allItems: NewsItem[] = [];
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        allItems.push(...result.value);
      } else {
        logger.error(`Failed to fetch RSS feed ${feeds[index].name}:`, result.reason?.message ?? result.reason);
      }
    });

    return allItems;
  }

  private async fetchSingleSubreddit(subreddit: typeof REDDIT_SUBREDDITS[number]): Promise<NewsItem[]> {
    const redditUrl = `https://www.reddit.com/r/${subreddit}/hot.json?limit=25`;
    const url = getFeedProxyUrl(redditUrl);

    const response = await axiosGetWithRetry(url, {
      timeout: 10000,
      headers: getRequestHeaders(false),
    });

    const validPosts = redditParser.filterValidPosts(
      response.data.data.children.map((child: { data: RedditPostRaw }) => child.data)
    );

    const posts = validPosts.map(post => redditParser.parsePost(post, subreddit));
    logger.success(`Fetched ${posts.length} posts from r/${subreddit}`);
    return posts;
  }

  private async fetchRedditNews(onSourceLoaded?: (items: NewsItem[]) => void): Promise<NewsItem[]> {
    const flags = await featureFlagsService.getFlags();
    if (!flags.redditEnabled) {
      return [];
    }

    const results = await Promise.allSettled(
      REDDIT_SUBREDDITS.map(async subreddit => {
        const posts = await this.fetchSingleSubreddit(subreddit);
        onSourceLoaded?.(posts);
        return posts;
      })
    );

    const allPosts: NewsItem[] = [];
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        allPosts.push(...result.value);
      } else {
        logger.error(`Failed to fetch r/${REDDIT_SUBREDDITS[index]}:`, result.reason?.message ?? result.reason);
      }
    });

    return allPosts;
  }

  private async resolveArticleImages(items: NewsItem[]): Promise<void> {
    const results = await Promise.allSettled(
      items.map(async (item) => {
        const ogImage = await this.fetchOgImage(item.url);
        if (ogImage) {
          item.imageUrl = ogImage;
        }
      })
    );

    const resolved = results.filter(r => r.status === 'fulfilled').length;
    logger.debug('OG image resolution', `${resolved}/${items.length} succeeded`);
  }

  private async fetchOgImage(articleUrl: string): Promise<string | undefined> {
    try {
      // Routed through our own /api/rss-proxy on web (allowlisted by
      // trusted domain, see that route) rather than the third-party CORS
      // proxy - sources with no embedded RSS image at all (e.g.
      // TechCrunch) depend entirely on this succeeding for every article.
      const url = getFeedProxyUrl(articleUrl);
      const response = await axios.get(url, {
        timeout: 8000,
        headers: { 'Accept': 'text/html', 'User-Agent': 'Lightbulb News App/1.0' },
        // The full page is downloaded (axios has no way to stop after
        // </head>); we only limit how much of it we scan below.
        responseType: 'text',
      });

      const html = typeof response.data === 'string' ? response.data : '';
      // Limit search to the <head> section for efficiency
      const headEnd = html.indexOf('</head>');
      const headHtml = headEnd > 0 ? html.substring(0, headEnd) : html.substring(0, 10000);

      const ogMatch = headHtml.match(/<meta[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["']/i)
        || headHtml.match(/<meta[^>]*content=["']([^"']+)["'][^>]*property=["']og:image["']/i);

      if (ogMatch?.[1]) {
        logger.debug(`Resolved OG image for ${articleUrl}`, ogMatch[1]);
        return ogMatch[1];
      }
    } catch (error: any) {
      logger.debug(`Failed to fetch OG image for ${articleUrl}`, error.message);
    }
    return undefined;
  }

  // onProgress, when given, fires with the running (deduped/filtered/sorted)
  // result each time one more source finishes, instead of the caller only
  // ever seeing the final all-13-feeds result. The return value is still
  // the same final, complete list either way - onProgress is purely an
  // early-render hint, not a replacement for awaiting the result.
  async fetchAllNews(
    config?: FilterConfig,
    onProgress?: (partial: NewsItem[]) => void,
    region: Region | 'unspecified' = 'unspecified'
  ): Promise<NewsItem[]> {
    this.savedAt = null;
    try {
      const cached = await this.getCachedNews(region, CACHE_CONFIG.NEWS_DURATION);
      if (cached) {
        logger.info('Using cached news data');
        return cached;
      }

      logger.info('Fetching fresh news data...');
      // The last good edition: on a bad signal some feeds don't come back,
      // and their stories are kept from it rather than lost.
      const saved = await this.getCachedNews(region, SAVED_MAX_AGE_MS);

      const accumulated: NewsItem[] = [];
      const emitProgress = (newItems: NewsItem[]) => {
        if (!onProgress) return;
        accumulated.push(...newItems);
        onProgress(sortPosts(filterPosts(deduplicatePosts(accumulated), config)));
      };

      const [rssNews, redditNews] = await Promise.all([
        this.fetchRSSNews(region, emitProgress),
        this.fetchRedditNews(emitProgress),
      ]);

      const fresh = [...rssNews, ...redditNews];
      const allNews = [...fresh, ...carriedOver(saved ?? [], fresh)];
      const deduplicated = deduplicatePosts(allNews);
      const filtered = filterPosts(deduplicated, config);
      const sorted = sortPosts(filtered);

      // Don't cache a totally empty result - it's much more likely every
      // feed failed (e.g. the CORS proxy web relies on having a bad few
      // minutes) than that there's genuinely nothing to show, and caching
      // it would make the next load keep serving "no articles" for
      // NEWS_DURATION instead of naturally retrying.
      if (sorted.length > 0) {
        await this.cacheNews(sorted, region);
      } else if (saved) {
        this.savedAt = await this.cachedAt();
        return saved;
      }

      logger.success(`Fetched ${sorted.length} news items (${rssNews.length} RSS, ${redditNews.length} Reddit, removed ${allNews.length - deduplicated.length} duplicates)`);
      return sorted;
    } catch (error) {
      logger.error('Error fetching news:', error);
      const saved = await this.getCachedNews(region, SAVED_MAX_AGE_MS);
      if (saved) this.savedAt = await this.cachedAt();
      return saved ?? [];
    }
  }

  private async getCachedNews(region: Region | 'unspecified', maxAge: number): Promise<NewsItem[] | null> {
    try {
      const cached = await AsyncStorage.getItem(CACHE_CONFIG.NEWS_KEY);
      if (!cached) return null;

      const { data, timestamp, stale, region: cachedRegion = 'unspecified' } = JSON.parse(cached);
      // Kept even when too old: it's what an offline reader sees. A feed
      // fetched for another city has the wrong local sources.
      if (cachedRegion !== region || Date.now() - timestamp > maxAge || (stale && maxAge === CACHE_CONFIG.NEWS_DURATION)) return null;

      return data.map((item: any) => ({
        ...item,
        publishedAt: new Date(item.publishedAt),
      }));
    } catch (error) {
      logger.error('Error reading cache:', error);
      return null;
    }
  }

  private async cacheNews(news: NewsItem[], region: Region | 'unspecified'): Promise<void> {
    try {
      await AsyncStorage.setItem(
        CACHE_CONFIG.NEWS_KEY,
        JSON.stringify({
          data: news,
          region,
          timestamp: Date.now(),
        })
      );
    } catch (error) {
      logger.error('Error caching news:', error);
    }
  }

  private async cachedAt(): Promise<Date | null> {
    const cached = await AsyncStorage.getItem(CACHE_CONFIG.NEWS_KEY);
    return cached ? new Date(JSON.parse(cached).timestamp) : null;
  }

  // Makes the next load fetch fresh news. The old copy stays, in case that
  // load fails.
  async clearCache(): Promise<void> {
    try {
      const cached = await AsyncStorage.getItem(CACHE_CONFIG.NEWS_KEY);
      if (!cached) return;
      await AsyncStorage.setItem(CACHE_CONFIG.NEWS_KEY, JSON.stringify({ ...JSON.parse(cached), stale: true }));
      logger.info('News cache marked stale');
    } catch {
      await AsyncStorage.removeItem(CACHE_CONFIG.NEWS_KEY);
    }
  }
}

export const newsService = new NewsService();
