import { NewsItem } from '@/types/news';

import { pickTopStories } from './topStories';

const NOW = new Date('2026-12-09T12:00:00Z').getTime();
const hoursAgo = (hours: number) => new Date(NOW - hours * 3600_000);

function makeItem(id: string, source: string, hours: number): NewsItem {
  return { id, title: id, url: `https://example.com/${id}`, source: { name: source, type: 'rss' }, publishedAt: hoursAgo(hours) };
}
// Every member of each cluster points at the others.
const indexOf = (...clusters: NewsItem[][]) =>
  new Map(clusters.flatMap(cluster => cluster.map(item => [item.id, cluster.filter(o => o !== item)] as const)));
const ids = (items: NewsItem[]) => items.map(item => item.id);

const reddit = makeItem('reddit', 'r/news', 0.1);
reddit.source.type = 'reddit';
const fresh = makeItem('fresh', 'CBC', 0.5);
const pairA = makeItem('pairA', 'BBC', 1);
const pairB = makeItem('pairB', 'NPR', 2);
const trioA = makeItem('trioA', 'BBC', 5);
const trioB = makeItem('trioB', 'NPR', 6);
const trioC = makeItem('trioC', 'NYTimes', 7);
const feed = [reddit, fresh, pairA, pairB, trioA, trioB, trioC];
const related = indexOf([pairA, pairB], [trioA, trioB, trioC]);

describe('pickTopStories', () => {
  it('ranks by how many outlets cover it, one card per story, then the latest from a news outlet', () => {
    expect(ids(pickTopStories(feed, related, 3, [], NOW))).toEqual(['trioA', 'pairA', 'fresh']);
  });

  it('does not repeat a story already in the local section', () => {
    expect(ids(pickTopStories(feed, related, 2, [trioC], NOW))).toEqual(['pairA', 'fresh']);
  });

  it('ignores coverage more than a day old', () => {
    const oldA = makeItem('oldA', 'BBC', 30);
    const oldB = makeItem('oldB', 'NPR', 31);
    expect(ids(pickTopStories([fresh, oldA, oldB], indexOf([oldA, oldB]), 1, [], NOW))).toEqual(['fresh']);
  });

  it('uses Reddit only when there is nothing else', () => {
    expect(ids(pickTopStories([reddit, fresh], new Map(), 1, [], NOW))).toEqual(['fresh']);
    expect(ids(pickTopStories([reddit], new Map(), 3, [], NOW))).toEqual(['reddit']);
  });
});
