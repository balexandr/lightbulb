import { NewsItem } from '@/types/news';

import { arrangeSports, isSportsFiller, sportsTag } from './sportsNews';

const NOW = new Date('2026-12-10T20:00:00Z').getTime();
let n = 0;
const story = (title: string, team: string, hoursAgo = 1): NewsItem => ({
  id: `s${++n}`, title, team, url: `https://x.com/${n}`, source: { name: 'Fan Site', type: 'rss' }, publishedAt: new Date(NOW - hoursAgo * 3600_000),
});

describe('sportsTag', () => {
  it.each([
    ['Colts vs. Eagles Injury Report', 'Injury'],
    ['Jaylen Brown remains out vs. Pistons', 'Injury'],
    ['It’s Woll For a While – Vladar out 2-4 Weeks', 'Injury'],
    ['Phillies trade Bohm to Seattle', 'Trade'],
    ['Phillies select Danny Watson in MiLB Rule 5 draft', 'Draft'],
    ['Eagles sign OLB Mason Reiger to the active roster', 'Roster move'],
    ['Flyers fire head coach', 'Coaching'],
  ])('%s is %s', (title, tag) => expect(sportsTag(title)).toBe(tag));

  it.each([
    'The Sixers shouldn’t trade anyone right now',
    'Eagles-only mock draft, season is already over edition',
    'Is Kevin Love still worth a roster spot?',
    '5 Trade Targets for the Flyers',
    'Bryce Harper shows signs of age',
    'Eagles beat Colts',
  ])('%s has no tag', title => expect(sportsTag(title)).toBeNull());
});

it('spots filler', () => {
  expect(isSportsFiller('Sixers-Pistons: Game Discussion Thread')).toBe(true);
  expect(isSportsFiller('Polymarket Promo Code: Get $25 Bonus')).toBe(true);
  expect(isSportsFiller('Eagles sign a kicker')).toBe(false);
});

describe('arrangeSports', () => {
  const none = new Map<string, NewsItem[]>();

  it('puts big news first, then each team, with no story twice', () => {
    const trade = story('Phillies trade Bohm', 'Phillies');
    const recap = story('Eagles beat Colts', 'Eagles');
    expect(arrangeSports([recap, trade], none, NOW)).toEqual([
      { label: 'Big News', items: [trade] },
      { label: 'Eagles', items: [recap] },
    ]);
  });

  it('leaves old news out of the big news', () => {
    expect(arrangeSports([story('Phillies trade Bohm', 'Phillies', 80)], none, NOW)[0].label).toBe('Phillies');
  });

  it('lets no team fill up the big news', () => {
    const many = Array.from({ length: 5 }, () => story('Eagles injury report', 'Eagles'));
    expect(arrangeSports(many, none, NOW)[0].items).toHaveLength(2);
  });

  it('shows one outlet of the same story', () => {
    const a = story('Eagles sign Reiger', 'Eagles');
    const b = story('Eagles signing Reiger to roster', 'Eagles');
    expect(arrangeSports([a, b], new Map([[a.id, [b]]]), NOW)[0].items).toEqual([a]);
  });
});
