import { NewsItem } from '@/types/news';
import { canIlluminate } from '@/utils/canIlluminate';

const story = (over: Partial<NewsItem> = {}): NewsItem => ({ id: 'x', title: 'Something happened', url: 'https://x.com', source: { name: 'BBC', type: 'rss' }, publishedAt: new Date(), ...over });
const line = (length: number) => 'x'.repeat(length);

describe('canIlluminate', () => {
  it('takes more than a short line', () => {
    expect(canIlluminate(story())).toBe(false);
    expect(canIlluminate(story({ description: line(119) }))).toBe(false);
    expect(canIlluminate(story({ description: line(120) }))).toBe(true);
    expect(canIlluminate(story({ description: line(150), team: 'Sixers' }))).toBe(false);
    expect(canIlluminate(story({ description: line(200), team: 'Sixers' }))).toBe(true);
  });

  it('is yes when the whole story can be read', () => {
    expect(canIlluminate(story({ story: 'It all.', team: 'Sixers' }))).toBe(true);
    expect(canIlluminate(story({ url: 'https://whyy.org/articles/a' }))).toBe(true);
    expect(canIlluminate(story({ url: 'https://whyy.org/articles/a', title: 'WHYY Newscast for Friday 9:00 a.m.' }))).toBe(false);
  });

  it("counts other outlets' lines, not its own again", () => {
    const from = (name: string) => [story({ source: { name, type: 'rss' }, description: line(80) })];
    expect(canIlluminate(story({ description: line(80) }), from('NPR'))).toBe(true);
    expect(canIlluminate(story({ description: line(80) }), from('BBC'))).toBe(false);
  });
});
