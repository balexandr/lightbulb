jest.mock('@upstash/redis', () => ({ Redis: jest.fn() }));

import { NewsItem } from '@/types/news';
import { articleCacheKey, normalizeItem } from '@/utils/storyExplainer';

import { illuminateItem } from './illuminateItem';

const item = (id: string, source: string, extra: Partial<NewsItem> = {}) =>
  ({ id, title: `Title ${id}`, url: `https://example.com/${id}`, source: { name: source, icon: '', type: 'rss' }, publishedAt: new Date(), domain: 'example.com', description: 'What happened.', ...extra }) as NewsItem;

describe('illuminateItem', () => {
  it('sends the story and other outlets, never the same outlet twice or a URL AI may not read', () => {
    const built = illuminateItem(item('a', 'WHYY', { story: 'The whole story.' }), [item('b', 'WHYY'), item('c', 'Billy Penn')]);
    expect(built).toEqual({
      title: 'Title a',
      domain: 'example.com',
      source: { name: 'WHYY' },
      description: 'What happened.',
      story: 'The whole story.',
      related: [{ title: 'Title c', source: { name: 'Billy Penn' }, description: 'What happened.' }],
    });
  });

  it("gives the app's request and the server's the same cache key", () => {
    const story = item('a', 'WHYY', { story: 'The whole story.' });
    const related = [item('c', 'Billy Penn')];
    const fromApp = normalizeItem(JSON.parse(JSON.stringify(illuminateItem(story, related))));
    const fromServer = normalizeItem(illuminateItem(story, related));
    expect(articleCacheKey(fromApp)).toBe(articleCacheKey(fromServer));
  });
});
