import { sectionsFor } from './sections';

const ids = (...args: Parameters<typeof sectionsFor>) => sectionsFor(...args).map(({ id }) => id);

it('has sports only where there are teams, and only if any are picked', () => {
  expect(ids('philadelphia')).toEqual(['front', 'sports', 'going-out', 'food', 'games']);
  expect(ids('philadelphia', ['Eagles', 'Sixers', 'Phillies', 'Flyers', 'Union'])).toEqual(['front', 'going-out', 'food', 'games']);
  expect(ids('seattle')).toEqual(['front', 'sports', 'going-out', 'food', 'games']);
});

it('has Going Out only for a city, not a broad region', () => {
  expect(ids('midwest')).toEqual(['front', 'games']);
  expect(ids('unspecified')).toEqual(['front', 'games']);
});

it('has Food & Drink only where there is food news or the Guide', () => {
  expect(ids('pittsburgh')).not.toContain('food');
  expect(ids('memphis')).toContain('food');
});

it("gives the reader's neighborhood its own page, under its name", () => {
  expect(ids('philadelphia')).not.toContain('neighborhood');
  const [, second] = sectionsFor('philadelphia', [], 'Fishtown');
  expect(second).toEqual({ id: 'neighborhood', label: 'Fishtown', masthead: 'Fishtown' });
});

it('puts Saved at the very back, once something is saved', () => {
  expect(ids('philadelphia', [], null)).not.toContain('saved');
  expect(ids('philadelphia', [], null, true).at(-1)).toBe('saved');
});
