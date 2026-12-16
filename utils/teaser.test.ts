import { teasers } from './teaser';

const now = new Date(2026, 11, 15, 18, 0); // Tuesday, 6 PM
const event = (name: string, date: string, time?: string) => ({ id: name, name, date, time, venue: 'Helium', url: 'https://example.com' });
const story = (title: string, kind: string) => ({ title, url: `https://e.com/${title}`, outlet: 'Eater Philly', publishedAt: now.toISOString(), kind }) as never;

describe('teasers', () => {
  it("turns through tonight's shows still to come, then quizzo, then later ones", () => {
    const [row] = teasers(
      { events: [event('Early Set', '2026-12-15', '13:00'), event('Late Set', '2026-12-15', '21:30'), event('Friday Show', '2026-12-18', '20:00')], quizzo: [{ bar: "Fergie's", day: 'Tuesday' }] as never },
      null,
      now
    );
    expect(row).toEqual({
      section: 'going-out',
      items: [
        { label: 'Tonight', text: 'Late Set · Helium · 9:30 PM', link: 'https://example.com' },
        { label: 'Tonight', text: 'Quizzo at 1 bar' },
        { label: 'Coming Up', text: 'Friday Show · Helium', link: 'https://example.com' },
      ],
    });
  });

  it('puts openings first, then what is coming, then critics picks', () => {
    const [row] = teasers(null, { picks: [{ name: 'Vetri', award: '1 Star', address: '', guide: 'https://guide.michelin.com/vetri' }], stories: [story('Old diner shuts', 'closing'), story('Taqueria opens in Fishtown', 'opened')] }, now);
    expect(row.items).toMatchObject([
      { label: 'Just Opened', text: 'Taqueria opens in Fishtown', article: { title: 'Taqueria opens in Fishtown', url: 'https://e.com/Taqueria opens in Fishtown' } },
      { label: "Critics' Pick", text: 'Vetri · ★', link: 'https://guide.michelin.com/vetri' },
    ]);
  });

  it("takes each team's top story", () => {
    const news = (title: string) => ({ title }) as never;
    const [row] = teasers(null, null, now, [
      { label: 'Eagles', items: [news('Eagles clinch the division'), news('Older')] },
      { label: 'Sixers', items: [] },
      { label: 'Flyers', items: [news('Flyers win in overtime')] },
    ]);
    expect(row).toEqual({
      section: 'sports',
      items: [
        { label: 'Eagles', text: 'Eagles clinch the division', article: { title: 'Eagles clinch the division' } },
        { label: 'Flyers', text: 'Flyers win in overtime', article: { title: 'Flyers win in overtime' } },
      ],
    });
  });

  it('never shows a blank', () => {
    const [row] = teasers({ events: [event('  ', '2026-12-15', '21:00'), event('Late Set', '2026-12-15', '21:30')] }, null, now, [{ label: 'Eagles', items: [{ title: '' } as never] }]);
    expect(row.items.map(item => item.text)).toEqual(['Late Set · Helium · 9:30 PM']);
  });

  it('offers nothing when there is nothing', () => {
    expect(teasers({ events: [] }, { picks: [], stories: [] }, now, [])).toEqual([]);
  });
});
