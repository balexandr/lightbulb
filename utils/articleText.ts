import { Readability } from '@mozilla/readability';
import { parseHTML } from 'linkedom';

import { isFullTextHost } from '@/utils/fullTextHosts';
import { cleanHTML } from '@/utils/textUtils';

export { FULL_TEXT_HOSTS, isFullTextHost } from '@/utils/fullTextHosts';

// Full article text for Illuminate, only from outlets whose robots.txt
// allows AI use (the list and why: utils/fullTextHosts.ts). SERVER-ONLY -
// pulls in a DOM parser; the app imports utils/fullTextHosts.ts instead.
// Every other source keeps using the feed's own <description>.
//
// Guardrails, all deliberate:
// - Host allowlist below, enforced here - the client only sends a URL as a
//   hint, so this is also what stops the route being used to fetch
//   arbitrary URLs (SSRF).
// - An honest User-Agent that names us and links to the site, and a live
//   robots.txt check (cached a day), so an outlet that later blocks us is
//   respected without a code change.
// - Short timeout and a size cap; any failure returns null and the caller
//   falls back to the summary. Never stored or shown to users - it only
//   feeds the fact prompt, which already forbids reproducing text.

export const ARTICLE_TEXT_MAX_LENGTH = 6000;
export const LIGHTBULB_USER_AGENT = 'LightbulbBot/1.0 (+https://getlightbulb.app)';
const ROBOTS_AGENT = 'lightbulbbot';
const FETCH_TIMEOUT_MS = 5000;
const MAX_HTML_BYTES = 2_000_000;
const ROBOTS_TTL_MS = 24 * 60 * 60 * 1000;
const MIN_ARTICLE_LENGTH = 300;

// Newsletter/sponsor/feedback blurbs outlets drop into the story body.
const BOILERPLATE = /thanks our sponsors|become a .* sponsor|sign up for|newsletter|let us know!|support (our|local) journalism|donate/i;

// Wire copy (stations repost Associated Press and Reuters stories). The
// station allowing AI doesn't mean the wire service does, so those stay
// summary-only.
const WIRE_DATELINE = /\((?:AP|Associated Press|Reuters)\)\s*[—–-]/;
const WIRE_LOOKAHEAD = 400;

interface RobotsRules {
  allow: string[];
  disallow: string[];
}

const robotsCache = new Map<string, { rules: RobotsRules | null; fetchedAt: number }>();

// Minimal robots.txt reading: the group naming our agent if there is one,
// else the `*` group; longest matching Allow/Disallow prefix wins (the
// standard rule). Wildcards inside paths aren't needed for these outlets.
export function parseRobots(text: string): RobotsRules {
  const groups: { agents: string[]; rules: RobotsRules }[] = [];
  let current: { agents: string[]; rules: RobotsRules } | null = null;
  let lastWasAgent = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*/, '').trim();
    const match = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line);
    if (!match) continue;
    const field = match[1].toLowerCase();
    const value = match[2].trim();
    if (field === 'user-agent') {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: { allow: [], disallow: [] } };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current || !value) continue;
    if (field === 'allow') current.rules.allow.push(value);
    if (field === 'disallow') current.rules.disallow.push(value);
  }
  const ours = groups.find(g => g.agents.some(a => a !== '*' && ROBOTS_AGENT.includes(a)));
  const star = groups.find(g => g.agents.includes('*'));
  return (ours ?? star)?.rules ?? { allow: [], disallow: [] };
}

export function robotsAllows(rules: RobotsRules, path: string): boolean {
  const longest = (prefixes: string[]) =>
    prefixes.filter(p => path.startsWith(p)).reduce((max, p) => Math.max(max, p.length), -1);
  const disallowed = longest(rules.disallow);
  return disallowed === -1 || longest(rules.allow) >= disallowed;
}

async function fetchWithTimeout(url: string): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, {
      headers: { 'User-Agent': LIGHTBULB_USER_AGENT, Accept: 'text/html,text/plain' },
      signal: controller.signal,
      redirect: 'follow',
    });
  } finally {
    clearTimeout(timer);
  }
}

async function getRobots(origin: string): Promise<RobotsRules | null> {
  const cached = robotsCache.get(origin);
  if (cached && Date.now() - cached.fetchedAt < ROBOTS_TTL_MS) return cached.rules;
  let rules: RobotsRules | null;
  try {
    const response = await fetchWithTimeout(`${origin}/robots.txt`);
    // No robots.txt means no restrictions; any other failure means we
    // can't confirm permission, so we don't fetch.
    rules = response.status === 404 ? { allow: [], disallow: [] } : response.ok ? parseRobots(await response.text()) : null;
  } catch {
    rules = null;
  }
  robotsCache.set(origin, { rules, fetchedAt: Date.now() });
  return rules;
}

// Finds the story on any outlet's page with Mozilla's Readability (the
// Firefox Reader View engine) - each site's layout differs, and per-site
// selectors would break on every redesign - then keeps its paragraphs.
export function extractArticleText(html: string): string | null {
  let content: string | null | undefined;
  try {
    const { document } = parseHTML(html);
    content = new Readability(document as unknown as Document).parse()?.content;
  } catch {
    return null;
  }
  if (!content) return null;
  const body = content.replace(/<(script|style|noscript|figure|figcaption|aside|form)\b[\s\S]*?<\/\1>/gi, '');
  const paragraphs: string[] = [];
  const paragraphTag = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
  for (let p = paragraphTag.exec(body); p; p = paragraphTag.exec(body)) {
    const text = cleanHTML(p[1]).replace(/\s+/g, ' ').trim();
    if (text.length >= 25 && !BOILERPLATE.test(text)) paragraphs.push(text);
  }
  const joined = paragraphs.join('\n\n');
  if (joined.length < MIN_ARTICLE_LENGTH) return null;
  if (WIRE_DATELINE.test(joined.slice(0, WIRE_LOOKAHEAD))) return null;
  if (joined.length <= ARTICLE_TEXT_MAX_LENGTH) return joined;
  const cut = joined.slice(0, ARTICLE_TEXT_MAX_LENGTH);
  return `${cut.slice(0, cut.lastIndexOf(' '))}…`;
}

export async function fetchArticleText(url: string): Promise<string | null> {
  if (!isFullTextHost(url)) return null;
  try {
    const { origin, pathname } = new URL(url);
    const rules = await getRobots(origin);
    if (!rules || !robotsAllows(rules, pathname)) return null;
    const response = await fetchWithTimeout(url);
    // A redirect off the allowlist (or to http) is treated as a refusal.
    if (!response.ok || (response.url && !isFullTextHost(response.url))) return null;
    const declared = Number(response.headers.get('content-length') ?? 0);
    if (declared > MAX_HTML_BYTES) return null;
    const html = await response.text();
    if (html.length > MAX_HTML_BYTES) return null;
    return extractArticleText(html);
  } catch {
    return null;
  }
}

// Test seam: module-level cache would otherwise leak between tests.
export function clearRobotsCache(): void {
  robotsCache.clear();
}
