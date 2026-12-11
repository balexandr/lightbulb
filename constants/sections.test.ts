import { sectionsFor } from './sections';

it('has sports only where there are teams, and only if any are picked', () => {
  const ids = (...args: Parameters<typeof sectionsFor>) => sectionsFor(...args).map(({ id }) => id);
  expect(ids('philadelphia')).toEqual(['front', 'sports']);
  expect(ids('philadelphia', ['Eagles', 'Sixers', 'Phillies', 'Flyers', 'Union'])).toEqual(['front']);
  expect(ids('midwest')).toEqual(['front']);
  expect(ids('seattle')).toEqual(['front', 'sports']);
  expect(ids('unspecified')).toEqual(['front']);
});
