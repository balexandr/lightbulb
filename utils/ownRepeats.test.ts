import { NewsItem } from '@/types/news';
import { dropLiveBlogRepeats } from '@/utils/storyClustering';
import { pickTopStories } from '@/utils/topStories';

const item = (title: string, time: string, url: string, name = 'The Guardian'): NewsItem => ({ id: url, title, url, source: { name, type: 'rss' }, publishedAt: new Date(`2026-12-11T${time}:00Z`) });

// Seen for real.
const live = item('Russian strikes on Zaporizhzhia buses kill 25, as Ukrainian general killed in Kyiv - Europe live', '16:06', 'https://www.theguardian.com/world/live/2026/dec/11/a');
const article = item('Russian strike on Ukraine bus kills 20 as senior general dies in Kyiv car bombing', '15:48', 'https://www.theguardian.com/world/2026/dec/11/b');
const other = item('Colombian president says 20 Farc dissidents killed in airstrike on camp', '06:23', 'https://www.theguardian.com/world/2026/dec/11/c');

describe('one outlet, one story, twice', () => {
  it('keeps the newer of a live blog and an article', () => {
    expect(dropLiveBlogRepeats([live, article, other])).toEqual([live, other]);
    const updated = { ...article, publishedAt: new Date('2026-12-11T17:00:00Z') };
    expect(dropLiveBlogRepeats([updated, live, other])).toEqual([updated, other]);
    expect(dropLiveBlogRepeats([{ ...article, publishedAt: live.publishedAt }, live])).toHaveLength(1);
  });

  it("leaves other outlets' and alike headlines be", () => {
    const bbc = { ...article, id: 'bbc', source: { name: 'BBC', type: 'rss' as const } };
    const signings = [item('Phillies sign Jones to minor league deal', '12:00', 'https://x.com/1'), item('Phillies sign Smith to minor league deal', '13:00', 'https://x.com/2')];
    expect(dropLiveBlogRepeats([live, bbc, ...signings])).toHaveLength(4);
  });

  it("isn't in Top Stories twice", () => {
    const rewrite = item('Russian strike on Ukraine bus kills 22, general dies in Kyiv', '16:00', 'https://www.theguardian.com/world/2026/dec/11/d');
    expect(pickTopStories([rewrite, article, other], new Map(), 2)).toEqual([rewrite, other]);
  });
});
