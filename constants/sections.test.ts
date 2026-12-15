import { sectionsFor } from './sections';

const ids = (...args: Parameters<typeof sectionsFor>) => sectionsFor(...args).map(({ id }) => id);

it('has sports only where there are teams, and only if any are picked', () => {
  expect(ids('philadelphia')).toEqual(['front', 'sports', 'going-out']);
  expect(ids('philadelphia', ['Eagles', 'Sixers', 'Phillies', 'Flyers', 'Union'])).toEqual(['front', 'going-out']);
  expect(ids('seattle')).toEqual(['front', 'sports', 'going-out']);
});

it('has Going Out only for a city, not a broad region', () => {
  expect(ids('midwest')).toEqual(['front']);
  expect(ids('unspecified')).toEqual(['front']);
});
