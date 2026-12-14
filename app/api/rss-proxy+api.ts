import { REDDIT_SUBREDDITS, RSS_FEEDS, TRUSTED_NEWS_DOMAINS } from '@/constants/newsConfig';
import { SPORTS_FEEDS } from '@/constants/sports';
import { getClientIp } from '@/utils/clientIp';
import { RateLimiter } from '@/utils/rateLimiter';

// The web build can't fetch RSS/Reddit feeds (or scrape article pages for
// an OG image) directly - those origins don't send CORS headers for our
// origin - and previously depended entirely on a third-party CORS proxy
// (api.allorigins.win), which turned out to have a full outage, taking
// every single source down with it at once. This first-party route
// replaces that dependency, using infrastructure this server already has.
//
// Two allowlists, not a general-purpose proxy:
// - Feed fetches must match one of our own known RSS/Reddit URLs exactly.
// - Article-page fetches (for OG-image scraping - a source like TechCrunch
//   has zero embedded images in its RSS, so every card depends on this)
//   only need the hostname to be one of TRUSTED_NEWS_DOMAINS, since the
//   exact article URL isn't known ahead of time. Either way, this can't be
//   used as an open relay for arbitrary requests (SSRF).
const RATE_LIMIT_MAX_REQUESTS = 300;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const rateLimiter = new RateLimiter(RATE_LIMIT_MAX_REQUESTS, RATE_LIMIT_WINDOW_MS);

const ALLOWED_URLS = new Set<string>([
  ...RSS_FEEDS.map(feed => feed.url),
  ...SPORTS_FEEDS.map(feed => feed.url),
  ...REDDIT_SUBREDDITS.map(subreddit => `https://www.reddit.com/r/${subreddit}/hot.json?limit=25`),
]);

const UPSTREAM_TIMEOUT_MS = 10000;
// Feeds and article pages run well under this; anything bigger isn't news.
const MAX_BODY_BYTES = 5 * 1024 * 1024;
// What it fetched is someone else's page: never run as one of ours.
const SAFE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "sandbox; default-src 'none'",
};

// Only the web version reads feeds through here, and the web version is
// hidden in production (see server.js), so there it's switched off.
function proxyEnabled(): boolean {
  return process.env.NODE_ENV !== 'production' || process.env.SHOW_WEB_APP === 'true';
}

function isAllowed(url: string): boolean {
  if (ALLOWED_URLS.has(url)) return true;
  try {
    return isAllowedTrustedDomain(new URL(url));
  } catch {
    return false;
  }
}

function isAllowedTrustedDomain(url: URL): boolean {
  if (url.protocol !== 'https:') return false;
  const hostname = url.hostname.toLowerCase();
  return TRUSTED_NEWS_DOMAINS.some(domain => hostname === domain || hostname.endsWith(`.${domain}`));
}

// Stops reading once past the cap, rather than holding all of it first.
async function readCapped(response: Response): Promise<Uint8Array | null> {
  if (!response.body) return new Uint8Array(await response.arrayBuffer());
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    all.set(chunk, at);
    at += chunk.byteLength;
  }
  return all;
}

export async function GET(request: Request): Promise<Response> {
  if (!proxyEnabled()) {
    return Response.json({ error: 'Not found.' }, { status: 404 });
  }
  const rateLimit = rateLimiter.check(getClientIp(request));
  if (rateLimit.limited) {
    return Response.json(
      { error: 'Too many requests. Please try again shortly.' },
      { status: 429, headers: { 'Retry-After': String(rateLimit.retryAfterSeconds) } }
    );
  }

  const targetUrlParam = new URL(request.url).searchParams.get('url');
  if (!targetUrlParam) {
    return Response.json({ error: 'URL not allowed.' }, { status: 403 });
  }

  if (!isAllowed(targetUrlParam)) {
    return Response.json({ error: 'URL not allowed.' }, { status: 403 });
  }

  try {
    const upstream = await fetch(targetUrlParam, {
      headers: { 'User-Agent': 'Lightbulb News App/1.0' },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });

    // A redirect must land somewhere allowed too.
    if (upstream.url && upstream.url !== targetUrlParam && !isAllowed(upstream.url)) {
      return Response.json({ error: 'URL not allowed.' }, { status: 403 });
    }
    if (Number(upstream.headers.get('content-length')) > MAX_BODY_BYTES) {
      return Response.json({ error: 'Too large.' }, { status: 413 });
    }
    const bytes = await readCapped(upstream);
    if (!bytes) {
      return Response.json({ error: 'Too large.' }, { status: 413 });
    }
    const contentType = upstream.headers.get('content-type') ?? 'application/octet-stream';
    return new Response(bytes as BodyInit, { status: upstream.status, headers: { 'Content-Type': contentType, ...SAFE_HEADERS } });
  } catch {
    return Response.json({ error: 'Upstream feed fetch failed.' }, { status: 502 });
  }
}
