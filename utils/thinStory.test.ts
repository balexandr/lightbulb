import { NewsItem } from '@/types/news';
import { isThinStory } from '@/utils/thinStory';

const story = (over: Partial<NewsItem>): NewsItem => ({ id: 'x', title: 'T', url: 'https://x.com', source: { name: 'The Sixer Sense', type: 'rss' }, publishedAt: new Date(), team: 'Sixers', ...over });

describe('isThinStory', () => {
  it('is a sports story with barely a line to go on', () => {
    expect(isThinStory(story({ description: 'A dud.' }))).toBe(true);
    expect(isThinStory(story({}))).toBe(true);
    expect(isThinStory(story({ description: 'x'.repeat(200) }))).toBe(false);
    expect(isThinStory(story({ story: 'It all.' }))).toBe(false);
    expect(isThinStory(story({ team: undefined }))).toBe(false);
  });

  it("counts other outlets' lines, not its own again", () => {
    const line = 'x'.repeat(150);
    expect(isThinStory(story({ description: line }), [story({ description: line, source: { name: 'Other', type: 'rss' } })])).toBe(false);
    expect(isThinStory(story({ description: line }), [story({ description: line })])).toBe(true);
  });
});
