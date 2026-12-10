import { NewsItem } from '@/types/news';

import { pickTodayCandidates } from './todayCandidates';

const NOW = new Date('2026-12-09T20:00:00Z').getTime();
const hour = 60 * 60 * 1000;
const item = (id: string, source: string, hoursOld = 1, title = `Story ${id}`): NewsItem => ({
  id, title, url: `https://example.com/${id}`, source: { name: source, type: 'rss' }, publishedAt: new Date(NOW - hoursOld * hour),
});

describe('pickTodayCandidates', () => {
  it("takes the city's recent stories first, then national ones", () => {
    const items = [item('n', 'NPR'), item('k', 'KJZZ'), item('w', 'WHYY'), item('old', 'KJZZ', 80), item('cast', 'KJZZ', 1, 'KJZZ Newscast')];
    const ids = pickTodayCandidates(items, new Map(), 'phoenix', NOW).map(i => i.id);
    expect(ids[0]).toBe('k');
    expect(ids).toContain('n');
    expect(ids).not.toContain('old');
  });

  it('never sends more than the server accepts', () => {
    const items = [...Array(30)].flatMap((_, i) => [item(`k${i}`, 'KJZZ'), item(`n${i}`, 'NPR')]);
    expect(pickTodayCandidates(items, new Map(), 'phoenix', NOW)).toHaveLength(24);
  });
});
