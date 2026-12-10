import { NewsItem } from '@/types/news';

import { buildRelatedArticlesIndex, diffTitleWords, diffWords, groupRelatedArticles } from './storyClustering';

// Flattens the token array back into plain text, so assertions below read
// like the rendered headline rather than a token-by-token dump.
function textOf(tokens: { text: string; shared: boolean }[]): string {
  return tokens.map(t => t.text).join('');
}

function uniqueWordsOf(tokens: { text: string; shared: boolean }[]): string[] {
  return tokens.filter(t => !t.shared && t.text.trim()).map(t => t.text);
}

function makeItem(overrides: Partial<NewsItem> = {}): NewsItem {
  return {
    id: overrides.id ?? 'id-1',
    title: 'A headline',
    url: 'https://example.com/a',
    source: { name: 'BBC', type: 'rss' },
    publishedAt: new Date('2024-06-01T12:00:00Z'),
    ...overrides,
  };
}

describe('groupRelatedArticles', () => {
  it('clusters articles from different sources covering the same story', () => {
    const bbc = makeItem({ id: 'bbc', title: 'Senate passes sweeping climate legislation', source: { name: 'BBC', type: 'rss' } });
    const npr = makeItem({ id: 'npr', title: 'Senate passes sweeping climate legislation bill', source: { name: 'NPR', type: 'rss' } });

    const clusters = groupRelatedArticles([bbc, npr]);

    expect(clusters).toHaveLength(1);
    expect(clusters[0].map(item => item.id).sort()).toEqual(['bbc', 'npr']);
  });

  it('does not cluster unrelated headlines', () => {
    const bbc = makeItem({ id: 'bbc', title: 'Senate passes sweeping climate legislation', source: { name: 'BBC', type: 'rss' } });
    const npr = makeItem({ id: 'npr', title: 'Local bakery wins national award', source: { name: 'NPR', type: 'rss' } });

    expect(groupRelatedArticles([bbc, npr])).toEqual([]);
  });

  it('does not cluster two articles from the same source, even with similar titles', () => {
    const first = makeItem({ id: 'a', title: 'Senate passes sweeping climate legislation', source: { name: 'BBC', type: 'rss' } });
    const second = makeItem({ id: 'b', title: 'Senate passes sweeping climate legislation bill', source: { name: 'BBC', type: 'rss' } });

    expect(groupRelatedArticles([first, second])).toEqual([]);
  });

  it('does not cluster similar headlines published far apart in time', () => {
    const bbc = makeItem({
      id: 'bbc',
      title: 'Senate passes sweeping climate legislation',
      source: { name: 'BBC', type: 'rss' },
      publishedAt: new Date('2024-01-01T00:00:00Z'),
    });
    const npr = makeItem({
      id: 'npr',
      title: 'Senate passes sweeping climate legislation bill',
      source: { name: 'NPR', type: 'rss' },
      publishedAt: new Date('2024-06-01T00:00:00Z'),
    });

    expect(groupRelatedArticles([bbc, npr])).toEqual([]);
  });

  it('groups three or more sources covering the same story into one cluster', () => {
    const bbc = makeItem({ id: 'bbc', title: 'Senate passes sweeping climate legislation', source: { name: 'BBC', type: 'rss' } });
    const npr = makeItem({ id: 'npr', title: 'Senate passes sweeping climate legislation bill', source: { name: 'NPR', type: 'rss' } });
    const guardian = makeItem({ id: 'guardian', title: 'Senate approves sweeping climate legislation', source: { name: 'The Guardian', type: 'rss' } });

    const clusters = groupRelatedArticles([bbc, npr, guardian]);

    expect(clusters).toHaveLength(1);
    expect(clusters[0]).toHaveLength(3);
  });
});

// Real headlines and summaries from 2026-12-09: the old headline-only
// matcher scored these below its cutoff and missed them.
describe('groupRelatedArticles on real coverage', () => {
  const from = (source: string, title: string, description: string) =>
    makeItem({ id: source, title, description, source: { name: source, type: 'rss' } });

  it('matches one event described in different words', () => {
    const clusters = groupRelatedArticles([
      from('BBC', 'Houthi projectile hits Riyadh skyscraper injuring at least 13, Saudi officials say', "Yemen's Iran-backed Houthi rebels warned they were preparing to strike the Kingdom Tower before the attack on Tuesday night."),
      from('NYTimes', 'Houthi Attack on Kingdom Tower in Saudi Arabia Injures 13, Officials Say', 'The attack on Kingdom Tower was the latest in a string of Houthi strikes on the Saudi capital of Riyadh. The militia says they are retaliation for Saudi attacks in Yemen.'),
      from('NPR', "The best games of 2026, picked by NPR's staff", 'Our favorite video games of the year.'),
      from('CBC', 'Best Theater of 2026', 'The critics choose the stage shows they loved this year.'),
    ]);
    expect(clusters.map(cluster => cluster.map(item => item.source.name))).toEqual([['BBC', 'NYTimes']]);
  });

  it('does not count a word-for-word republished story as other coverage', () => {
    const title = 'The Federal Reserve raises key interest rate despite pressure from Trump to cut';
    expect(groupRelatedArticles([from('NPR', title, 'x'), from('KPBS', title, 'x')])).toEqual([]);
  });
});

describe('buildRelatedArticlesIndex', () => {
  it('maps each clustered item to the other items in its cluster, excluding itself', () => {
    const bbc = makeItem({ id: 'bbc', title: 'Senate passes sweeping climate legislation', source: { name: 'BBC', type: 'rss' } });
    const npr = makeItem({ id: 'npr', title: 'Senate passes sweeping climate legislation bill', source: { name: 'NPR', type: 'rss' } });
    const unrelated = makeItem({ id: 'other', title: 'Local bakery wins national award', source: { name: 'CBC', type: 'rss' } });

    const index = buildRelatedArticlesIndex([bbc, npr, unrelated]);

    expect(index.get('bbc')?.map(item => item.id)).toEqual(['npr']);
    expect(index.get('npr')?.map(item => item.id)).toEqual(['bbc']);
    expect(index.has('other')).toBe(false);
  });
});

describe('local outlets', () => {
  const strike = (id: string, name: string, place: string) =>
    makeItem({ id, title: `Detainees start hunger strike at ${place} ICE detention center`, source: { name, type: 'rss' } });

  it('never matches local outlets from different cities', () => {
    expect(groupRelatedArticles([strike('a', 'WUWM', 'Dodge'), strike('b', 'TPR', 'Pearsall')])).toEqual([]);
  });

  it('still matches two outlets from the same city', () => {
    expect(groupRelatedArticles([strike('a', 'WHYY', 'Moshannon'), strike('b', 'Billy Penn', 'Moshannon')]).length
      + groupRelatedArticles([strike('a', 'WHYY', 'Moshannon'), strike('b', 'Billy Penn', 'Moshannon Valley')]).length).toBe(1);
  });

  it('needs more in common between a local and a national outlet', () => {
    const local = makeItem({ id: 'l', title: 'Broward approves data center moratorium construction', source: { name: 'WLRN', type: 'rss' } });
    const national = makeItem({ id: 'n', title: 'Missouri data center moratorium construction', source: { name: 'Engadget', type: 'rss' } });
    expect(groupRelatedArticles([local, national])).toEqual([]);
  });

  it('ignores requests for reader stories', () => {
    const callout = makeItem({ id: 'c', title: 'Buying ACA health insurance marketplace plans? Tell us about it', source: { name: 'NPR', type: 'rss' } });
    const story = makeItem({ id: 's', title: 'Buying ACA health insurance marketplace plans gets harder', source: { name: 'BBC', type: 'rss' } });
    expect(groupRelatedArticles([callout, story])).toEqual([]);
  });
});

describe('diffTitleWords', () => {
  it('marks every word shared for identical titles', () => {
    const tokens = diffTitleWords('Senate passes climate bill', 'Senate passes climate bill');
    expect(uniqueWordsOf(tokens)).toEqual([]);
    expect(textOf(tokens)).toBe('Senate passes climate bill');
  });

  it('reconstructs the exact original text, including spacing', () => {
    const tokens = diffTitleWords('Senate passes bill', 'Senate quickly passes a new bill');
    expect(textOf(tokens)).toBe('Senate quickly passes a new bill');
  });

  it('marks only the words unique to the second title as unshared', () => {
    const tokens = diffTitleWords(
      'Protesters clash with police in downtown rally',
      'Rioters clash with police in downtown rally'
    );

    expect(uniqueWordsOf(tokens)).toEqual(['Rioters']);
  });

  it('marks every word unshared when titles have no overlap', () => {
    const tokens = diffTitleWords('Senate passes climate bill', 'Local bakery wins award');
    expect(uniqueWordsOf(tokens)).toEqual(['Local', 'bakery', 'wins', 'award']);
  });

  it('matches shared words case-insensitively but preserves original casing in the output', () => {
    const tokens = diffTitleWords('senate PASSES bill', 'Senate passes bill');
    expect(uniqueWordsOf(tokens)).toEqual([]);
    expect(textOf(tokens)).toBe('Senate passes bill');
  });

  it('handles a title longer than the reference without dropping trailing words', () => {
    const tokens = diffTitleWords('City approves budget', 'City council finally approves the new annual budget unanimously');
    expect(textOf(tokens)).toBe('City council finally approves the new annual budget unanimously');
    expect(uniqueWordsOf(tokens)).toEqual(['council', 'finally', 'the', 'new', 'annual', 'unanimously']);
  });

  it('handles an empty title without throwing', () => {
    expect(diffTitleWords('', 'Something happened')).toEqual([{ text: 'Something', shared: false }, { text: ' ', shared: false }, { text: 'happened', shared: false }]);
    expect(diffTitleWords('Something happened', '')).toEqual([]);
  });
});

describe('diffWords', () => {
  it('is the same function as diffTitleWords, reused for arbitrary sentences, not just headlines', () => {
    expect(diffWords).toBe(diffTitleWords);
    expect(diffWords('This affects your region.', 'This affects your region and age group.')).toEqual(
      diffTitleWords('This affects your region.', 'This affects your region and age group.')
    );
  });
});
