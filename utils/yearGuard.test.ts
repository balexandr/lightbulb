import { findInventedYears, stripYears } from './yearGuard';

const NOW = new Date('2026-12-09T12:00:00Z');

describe('findInventedYears', () => {
  it('flags a year the source never states', () => {
    expect(findInventedYears('It fell between November 2024 and October 2025.', 'between last November and this past October', NOW)).toEqual(['2024', '2025']);
  });

  it('allows years from the source, this year, and next year', () => {
    expect(findInventedYears('A 2021 rule, changed in 2026, ends July 1, 2027.', 'the rule from 2021', NOW)).toEqual([]);
  });
});

describe('stripYears', () => {
  it.each([
    ['It fell between November 2024 and October 2025.', ['2024', '2025'], 'It fell between November and October.'],
    ['Prices rose in 2024 and held.', ['2024'], 'Prices rose and held.'],
    ['It starts July 1, 2025, for everyone.', ['2025'], 'It starts July 1, for everyone.'],
  ])('%s', (text, years, expected) => expect(stripYears(text, years)).toBe(expected));
});
