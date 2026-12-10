import { NewsItem } from '@/types/news';

import { LOCAL_STORIES_COUNT, splitLocalStories } from './localStories';

const NOW = new Date('2026-12-09T12:00:00Z').getTime();

function makeItem(id: string, source: string, overrides: Partial<NewsItem> = {}): NewsItem {
  return {
    id,
    title: `Story ${id}`,
    url: `https://example.com/${id}`,
    source: { name: source, type: 'rss' },
    publishedAt: new Date(NOW - 60_000),
    ...overrides,
  };
}

const ids = (items: NewsItem[]) => items.map(item => item.id);

describe('splitLocalStories', () => {
  it("pulls out only the reader's own city, keeping the rest in order", () => {
    const items = [makeItem('a', 'BBC'), makeItem('b', 'KCUR'), makeItem('c', 'WHYY'), makeItem('d', 'NPR')];
    const { local, rest } = splitLocalStories(items, 'kansas-city', NOW);
    expect(ids(local)).toEqual(['b']);
    expect(ids(rest)).toEqual(['a', 'c', 'd']);
  });

  it('caps the section and leaves the overflow in the rest of the feed', () => {
    const items = Array.from({ length: LOCAL_STORIES_COUNT + 2 }, (_, i) => makeItem(`k${i}`, 'KCUR'));
    const { local, rest } = splitLocalStories(items, 'kansas-city', NOW);
    expect(local).toHaveLength(LOCAL_STORIES_COUNT);
    expect(ids(rest)).toEqual(['k5', 'k6']);
  });

  it('keeps week-old stories, newscasts, and program pages out of the section', () => {
    const items = [
      makeItem('old', 'WHYY', { publishedAt: new Date(NOW - 8 * 24 * 60 * 60 * 1000) }),
      makeItem('audio', 'WHYY', { title: 'WHYY Newscast for Wednesday 4:00 p.m.' }),
      makeItem('show', 'WHYY', { title: 'Flavia: Girl Detective', url: 'https://whyy.org/episodes/flavia-girl-detective/' }),
      makeItem('real', 'WHYY'),
    ];
    const { local, rest } = splitLocalStories(items, 'philadelphia', NOW);
    expect(ids(local)).toEqual(['real']);
    expect(ids(rest)).toEqual(['old', 'audio', 'show']);
  });

  it('has no local stories without a city', () => {
    const items = [makeItem('a', 'WHYY')];
    expect(splitLocalStories(items, 'unspecified', NOW)).toEqual({ local: [], rest: items });
    expect(splitLocalStories(items, 'northeast', NOW).local).toEqual([]);
  });
});
