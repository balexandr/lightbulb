import { NewsItem } from '@/types/news';

import { moveToFront, pickLead } from './leadStory';

const NOW = new Date('2026-12-10T18:00:00Z').getTime();
const make = (id: string, title = `City council passes budget ${id}`, hours = 1): NewsItem => ({
  id, title, url: `https://whyy.org/${id}`, source: { name: 'WHYY', type: 'rss' }, publishedAt: new Date(NOW - hours * 3600_000),
});
const none = new Map<string, NewsItem[]>();
const fun = make('fun', 'Earth, Wind & Fire, Firebird Festival, ‘Shrek’ and more in this week’s ‘Things to Do’');
const a = make('a');
const b = make('b');

describe('pickLead', () => {
  it('uses the front-page ranking, biggest first', () => {
    expect(pickLead([fun, a, b], ['gone', 'b', 'a'], none, [], NOW)).toBe(b);
  });
  it('never repeats a story shown above', () => {
    expect(pickLead([a, b], ['a', 'b'], none, ['a'], NOW)).toBe(b);
  });
  it('without a ranking, skips soft news for real news', () => {
    expect(pickLead([fun, a, b], [], none, [], NOW)).toBe(a);
  });
  describe('covered by two or more newsrooms', () => {
    const from = (name: string): NewsItem => ({ ...make(name), source: { name, type: 'rss' } });

    it('beats the ranking, and the most newsrooms wins', () => {
      expect(pickLead([a, b], ['a'], new Map([['b', [from('NPR')]]]), [], NOW)).toBe(b);
      expect(pickLead([a, b], ['a'], new Map([['a', [from('NPR')]], ['b', [from('NPR'), from('BBC')]]]), [], NOW)).toBe(b);
    });
    it('breaks a tie by the ranking', () => {
      expect(pickLead([a, b], ['b'], new Map([['a', [from('NPR')]], ['b', [from('BBC')]]]), [], NOW)).toBe(b);
    });
    it('does not count sister newsrooms, old news, or soft news', () => {
      const old = make('old', undefined, 30);
      const related = new Map([['b', [from('Billy Penn')]], ['old', [from('NPR')]], ['fun', [from('NPR')]]]);
      expect(pickLead([fun, old, b, a], ['a'], related, [], NOW)).toBe(a);
    });
  });
  it('takes soft news only when there is nothing else', () => {
    expect(pickLead([fun], [], none, [], NOW)).toBe(fun);
    expect(pickLead([], [], none, [], NOW)).toBeUndefined();
  });
});

it('moves the lead to the front, once', () => {
  expect(moveToFront([a, b], b)).toEqual([b, a]);
  expect(moveToFront([a], undefined)).toEqual([a]);
});
