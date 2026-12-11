import { isLocalFeed } from '@/constants/newsConfig';
import { NewsItem } from '@/types/news';
import { findFeedConfig } from '@/utils/sourceTrust';

// Cheap, local, zero-API-cost heuristic per docs/TECHNICAL_GUIDE.md §16.3 #1
// ("Coverage comparison view"). Finds articles from *different* outlets
// covering the same story, using the headline and the feed's summary.
// Words are weighted by rarity across the current feed (TF-IDF cosine),
// so "Houthi" and "Riyadh" count for a lot and "Trump" or "2026" for
// little. Thresholds tuned 2026-12-09 on real feeds; imperfect by design,
// and the AI prompt is told a match can be wrong.

const STOPWORDS = new Set(
  (
    'the and for are was were with from its this that has have had been after over into amid says say said will would ' +
    'could about more than what who why how not but his her their they you your our out can may just also when where ' +
    'which while some all one two new first last year years day days week news live here there being during before ' +
    'between against other others most many much people get make made back top according still she him them these those'
  ).split(' ')
);

const MAX_HOURS_APART = 72;
// A headline word counts double a word that's only in the summary.
const TITLE_WEIGHT = 2;

// A match needs a high score, or a decent one with clearly overlapping
// headlines. Either way several words must be shared: one rare name in
// common isn't a shared story.
function isSameStory(score: number, sharedWords: number, sharedTitleWords: number): boolean {
  return (
    (score >= 0.3 && sharedWords >= 4 && sharedTitleWords >= 2) ||
    (score >= 0.27 && sharedWords >= 5 && sharedTitleWords >= 3)
  );
}

function stem(word: string): string {
  const base = word.replace(/'s?$/, '');
  if (base.length > 4 && base.endsWith('ies')) return `${base.slice(0, -3)}y`;
  if (base.length > 4 && base.endsWith('s') && !base.endsWith('ss')) return base.slice(0, -1);
  return base;
}

function significantWords(text: string): Set<string> {
  const words = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/’/g, "'")
    .toLowerCase()
    .match(/[a-z0-9]+(?:'[a-z]+)?/g);
  return new Set((words ?? []).map(stem).filter(word => word.length > 2 && !STOPWORDS.has(word)));
}

const REPEAT_TITLE_WORDS = 4;
const REPEAT_MAX_HOURS = 24;

// One outlet covering one story twice, going by the headlines.
export function isOwnRepeat(a: NewsItem, b: NewsItem): boolean {
  if (a.source.name !== b.source.name || hoursApart(a.publishedAt, b.publishedAt) > REPEAT_MAX_HOURS) return false;
  const words = significantWords(b.title);
  return [...significantWords(a.title)].filter(word => words.has(word)).length >= REPEAT_TITLE_WORDS;
}

const isLiveBlog = ({ url, title }: NewsItem) => /\/live(?:blog)?\//i.test(url) || /\blive(?: updates| blog)?\s*$/i.test(title);

// Where an outlet has a live blog and an article on the same story, keeps
// the newer, which has the latest facts. Only for live blogs: two ordinary
// headlines can be alike and be two stories ("Phillies sign...").
export function dropLiveBlogRepeats(items: NewsItem[]): NewsItem[] {
  return items.filter(
    item =>
      !items.some(
        other =>
          other !== item &&
          (isLiveBlog(item) || isLiveBlog(other)) &&
          (other.publishedAt > item.publishedAt || (+other.publishedAt === +item.publishedAt && isLiveBlog(item) && !isLiveBlog(other))) &&
          isOwnRepeat(item, other)
      )
  );
}

interface Vector {
  item: NewsItem;
  titleWords: Set<string>;
  // Unit-length, so a dot product is the cosine similarity.
  weights: Map<string, number>;
}

function vectorize(items: NewsItem[]): Vector[] {
  const documents = items.map(item => {
    const titleWords = significantWords(item.title);
    const counts = new Map<string, number>();
    significantWords(item.description ?? '').forEach(word => counts.set(word, 1));
    titleWords.forEach(word => counts.set(word, TITLE_WEIGHT));
    return { item, titleWords, counts };
  });
  const documentFrequency = new Map<string, number>();
  for (const { counts } of documents) {
    for (const word of counts.keys()) documentFrequency.set(word, (documentFrequency.get(word) ?? 0) + 1);
  }
  return documents.map(({ item, titleWords, counts }) => {
    const weights = new Map<string, number>();
    let sumOfSquares = 0;
    counts.forEach((count, word) => {
      const weight = count * Math.log(1 + items.length / documentFrequency.get(word)!);
      weights.set(word, weight);
      sumOfSquares += weight * weight;
    });
    const length = Math.sqrt(sumOfSquares) || 1;
    weights.forEach((weight, word) => weights.set(word, weight / length));
    return { item, titleWords, weights };
  });
}

function hoursApart(a: Date, b: Date): number {
  return Math.abs(a.getTime() - b.getTime()) / (1000 * 60 * 60);
}

// Requests for reader stories aren't coverage of anything.
const CALLOUT_TITLE = /\b(?:tell us|share your (?:story|experience)|we want to hear)\b/i;
// A city outlet and a national one need this much in common: local
// versions of a national trend (a data center moratorium here, another
// there) share vocabulary, not a story.
const LOCAL_TO_NATIONAL_MIN_WORDS = 6;

// Two local outlets can share a story only if they share a city - three
// hunger strikes at three detention centers are three stories.
function localRegionsOf(item: NewsItem): string[] | null {
  const feed = findFeedConfig(item.source.name);
  return feed && isLocalFeed(feed) ? feed.localRegions ?? [] : null;
}

// The match score, or null when the two aren't the same story.
function matchScore(a: Vector, b: Vector): number | null {
  if (a.item.source.name === b.item.source.name) return null;
  if (hoursApart(a.item.publishedAt, b.item.publishedAt) > MAX_HOURS_APART) return null;
  // Same headline word for word: one outlet republishing another (an NPR
  // station running NPR's story), not a second take on it.
  if (a.item.title.trim().toLowerCase() === b.item.title.trim().toLowerCase()) return null;
  if (CALLOUT_TITLE.test(a.item.title) || CALLOUT_TITLE.test(b.item.title)) return null;
  const regionsA = localRegionsOf(a.item);
  const regionsB = localRegionsOf(b.item);
  if (regionsA && regionsB && !regionsA.some(region => regionsB.includes(region))) return null;
  let score = 0;
  let shared = 0;
  let sharedTitle = 0;
  a.weights.forEach((weight, word) => {
    const other = b.weights.get(word);
    if (other === undefined) return;
    score += weight * other;
    shared += 1;
    if (a.titleWords.has(word) && b.titleWords.has(word)) sharedTitle += 1;
  });
  if (!!regionsA !== !!regionsB && shared < LOCAL_TO_NATIONAL_MIN_WORDS) return null;
  return isSameStory(score, shared, sharedTitle) ? score : null;
}

// Groups articles into clusters of 2+ *different* outlets on one story.
// Strongest pairs first; an article joins an existing cluster only if it
// matches at least half of it, so a chain of loosely related stories
// can't snowball into one.
export function groupRelatedArticles(items: NewsItem[]): NewsItem[][] {
  const vectors = vectorize(items);
  const pairs: { a: number; b: number; score: number }[] = [];
  const matched = new Set<string>();
  for (let a = 0; a < vectors.length; a++) {
    for (let b = a + 1; b < vectors.length; b++) {
      const score = matchScore(vectors[a], vectors[b]);
      if (score !== null) {
        pairs.push({ a, b, score });
        matched.add(`${a}:${b}`);
      }
    }
  }
  pairs.sort((x, y) => y.score - x.score);

  const isMatch = (a: number, b: number) => matched.has(a < b ? `${a}:${b}` : `${b}:${a}`);
  const clusters: number[][] = [];
  const clusterOf = new Map<number, number[]>();
  for (const { a, b } of pairs) {
    const clusterA = clusterOf.get(a);
    const clusterB = clusterOf.get(b);
    if (clusterA && clusterB) continue;
    const cluster = clusterA ?? clusterB;
    if (!cluster) {
      const created = [a, b];
      clusters.push(created);
      clusterOf.set(a, created);
      clusterOf.set(b, created);
      continue;
    }
    const joining = clusterA ? b : a;
    const sameOutlet = cluster.some(i => items[i].source.name === items[joining].source.name);
    const matches = cluster.filter(i => isMatch(i, joining)).length;
    if (!sameOutlet && matches * 2 >= cluster.length) {
      cluster.push(joining);
      clusterOf.set(joining, cluster);
    }
  }
  return clusters.map(cluster => cluster.sort((x, y) => x - y).map(i => items[i]));
}

export interface TitleDiffToken {
  text: string;
  // Part of the shared word sequence between the two titles (plain,
  // common wording), vs. unique to *this* title (highlighted). Mechanical
  // word-overlap only - no scoring, no color-by-source/lean, matching the
  // "checklist not a score" restraint §17.2/LEAN_LABELS already apply
  // elsewhere in this app, so the diff itself can't read as taking a side.
  // Render callers: one neutral highlight style only (the same yellow highlight
  // used for badges elsewhere, never color-by-source/lean), bold+background
  // together rather than color alone, no per-outlet divergence scoring.
  shared: boolean;
}

// Splits a title into words and the whitespace between them (kept as its
// own token so original spacing survives), so the diff below can render
// each word with its own shared/unique styling.
function wordTokens(title: string): string[] {
  return title.match(/\S+|\s+/g) ?? [];
}

// Word-level LCS (longest common subsequence) between two titles, case-
// insensitive - titles are short (well under 100 tokens), so the O(n·m)
// DP table is trivial. Returns `titleB`'s tokens only, each marked
// shared/unique relative to `titleA` - callers diff every other outlet's
// title against one reference (CoverageComparisonModal uses the cluster's
// lead item). Zero AI cost, reuses only already-fetched headline text.
export function diffTitleWords(titleA: string, titleB: string): TitleDiffToken[] {
  const tokensA = wordTokens(titleA);
  const tokensB = wordTokens(titleB);
  // Whitespace tokens compare as a single canonical space regardless of
  // run length, so incidental spacing differences (double space, a stray
  // tab) between two otherwise-identical titles never get flagged as a
  // word-level diff - only the words themselves are a meaningful diff.
  const normalize = (t: string) => (/^\s+$/.test(t) ? ' ' : t.toLowerCase());
  const normA = tokensA.map(normalize);
  const normB = tokensB.map(normalize);
  const n = tokensA.length;
  const m = tokensB.length;

  // dp[i][j] = length of the LCS of tokensA[i:] and tokensB[j:].
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = normA[i] === normB[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const result: TitleDiffToken[] = [];
  let i = 0;
  let j = 0;
  while (j < m) {
    if (i < n && normA[i] === normB[j]) {
      result.push({ text: tokensB[j], shared: true });
      i += 1;
      j += 1;
    } else if (i < n && dp[i + 1][j] >= dp[i][j + 1]) {
      i += 1;
    } else {
      result.push({ text: tokensB[j], shared: false });
      j += 1;
    }
  }
  return result;
}

// Same word-level LCS diff as above, reused verbatim for IlluminateModal's
// §19.1 "compare to the generic version" - the algorithm doesn't know or
// care whether its input is a headline or a sentence of explanation text,
// so there's no reason for a second implementation. The name is just a
// more accurate label for that second call site.
export const diffWords = diffTitleWords;

// Convenience lookup for the UI: item id -> the *other* items in its
// cluster (excluding itself), or an empty array if it's not part of one.
export function buildRelatedArticlesIndex(items: NewsItem[]): Map<string, NewsItem[]> {
  const index = new Map<string, NewsItem[]>();

  for (const cluster of groupRelatedArticles(items)) {
    for (const item of cluster) {
      index.set(item.id, cluster.filter(other => other.id !== item.id));
    }
  }

  return index;
}
