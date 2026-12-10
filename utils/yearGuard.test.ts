import { findInventedDates, findInventedYears, stripDates, stripYears } from './yearGuard';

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

describe('findInventedDates / stripDates', () => {
  // A Wednesday.
  const now = new Date('2026-12-09T20:00:00Z');

  it('catches the slip seen in real output', () => {
    const source = 'Missouri stores could lose hemp drinks on Friday.';
    const text = 'They could be gone starting Friday, December 13, unless Congress acts.';
    expect(findInventedDates(text, source, now)).toEqual(['December 13']);
    expect(stripDates(text, ['December 13'], source, now)).toBe('They could be gone starting Friday, unless Congress acts.');
  });

  it('allows a date the source gives, however it is written', () => {
    expect(findInventedDates('By December 16.', 'through Dec. 16', now)).toEqual([]);
    expect(findInventedDates('By December 16.', 'on 16 December', now)).toEqual([]);
    expect(findInventedDates('By December 16.', 'by 12/16', now)).toEqual([]);
    expect(findInventedDates('By December 16.', 'from Dec. 10-16', now)).toEqual([]);
    expect(findInventedDates('From 1st January.', 'on Jan. 1', now)).toEqual([]);
  });

  it('allows a weekday worked out correctly', () => {
    expect(findInventedDates('On Friday, December 11.', 'It happens Friday.', now)).toEqual([]);
    expect(findInventedDates('Signed December 9.', 'Signed this morning.', now)).toEqual([]);
  });

  it('ignores words and numbers that are not dates', () => {
    expect(findInventedDates('You may 16 times; March 2027; in June.', 'x', now)).toEqual([]);
  });

  it('drops a sentence it cannot fix, but never the only one', () => {
    expect(stripDates('Your bill rises. It starts March 3.', ['March 3'], 'x', now)).toBe('Your bill rises.');
    expect(stripDates('It starts March 3.', ['March 3'], 'x', now)).toBe('It starts March 3.');
  });
});
