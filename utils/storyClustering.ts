import { NewsItem } from '@/types/news';

// Cheap, local, zero-API-cost heuristic per docs/TECHNICAL_GUIDE.md §16.3 #1
// ("Coverage comparison view") - no AI call needed, this only reuses
// article data already fetched. Groups articles from *different* sources
// that are plausibly covering the same underlying story, based on
// significant-word overlap in the title and publish-time proximity.
// Imperfect by design (a real clustering pass is flagged as its own
// future project in §18.1) - good enough to power "here's how other
// outlets covered this" without any new cost or infrastructure.

const STOPWORDS = new Set([
  'the', 'a', 'an', 'to', 'of', 'in', 'on', 'for', 'and', 'or', 'is', 'are',
  'was', 'were', 'with', 'at', 'by', 'from', 'as', 'it', 'its', 'this',
  'that', 'has', 'have', 'had', 'be', 'been', 'after', 'over', 'into',
  'amid', 'says', 'say', 'said', 'will', 'would', 'could', 'about', 'more',
  'than', 'what', 'who', 'why', 'how', 'not', 'but', 'his', 'her', 'their',
]);

const SIMILARITY_THRESHOLD = 0.4;
const MAX_HOURS_APART = 72;

function significantWords(title: string): Set<string> {
  return new Set(
    title
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(word => word.length > 3 && !STOPWORDS.has(word))
  );
}

// Jaccard similarity over each title's significant words.
export function titleSimilarity(titleA: string, titleB: string): number {
  const wordsA = significantWords(titleA);
  const wordsB = significantWords(titleB);
  if (wordsA.size === 0 || wordsB.size === 0) {
    return 0;
  }

  let intersectionSize = 0;
  for (const word of wordsA) {
    if (wordsB.has(word)) {
      intersectionSize += 1;
    }
  }

  const unionSize = wordsA.size + wordsB.size - intersectionSize;
  return intersectionSize / unionSize;
}

function hoursApart(a: Date, b: Date): number {
  return Math.abs(a.getTime() - b.getTime()) / (1000 * 60 * 60);
}

// Groups articles into clusters of 2+ items from *different* sources that
// look like the same story. Single-pass/seed-based, not transitive closure
// - simple and good enough for a "compare coverage" prompt, not meant to be
// a precise dedup.
export function groupRelatedArticles(items: NewsItem[]): NewsItem[][] {
  const assigned = new Set<string>();
  const clusters: NewsItem[][] = [];

  for (const seed of items) {
    if (assigned.has(seed.id)) {
      continue;
    }

    const cluster = [seed];
    assigned.add(seed.id);

    for (const candidate of items) {
      if (assigned.has(candidate.id)) {
        continue;
      }
      if (candidate.source.name === seed.source.name) {
        continue;
      }
      if (hoursApart(seed.publishedAt, candidate.publishedAt) > MAX_HOURS_APART) {
        continue;
      }
      if (titleSimilarity(seed.title, candidate.title) >= SIMILARITY_THRESHOLD) {
        cluster.push(candidate);
        assigned.add(candidate.id);
      }
    }

    if (cluster.length > 1) {
      clusters.push(cluster);
    }
  }

  return clusters;
}

export interface TitleDiffToken {
  text: string;
  // Part of the shared word sequence between the two titles (plain,
  // common wording), vs. unique to *this* title (highlighted). Mechanical
  // word-overlap only - no scoring, no color-by-source/lean, matching the
  // "checklist not a score" restraint §17.2/LEAN_LABELS already apply
  // elsewhere in this app, so the diff itself can't read as taking a side.
  // Render callers: one neutral highlight style only (the same amber accent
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
