import { findLeaningTalk, stripLeaningSentences } from './leaningGuard';

describe('findLeaningTalk', () => {
  it('catches the slips seen in real output', () => {
    expect(findLeaningTalk('This is relevant to libertarian-leaning observers who track central bank transparency.', 'libertarian', 'The Fed...')).toEqual(['libertarian-leaning']);
    expect(findLeaningTalk('It matters to progressive observers focused on the dual mandate.', 'progressive', 'The Fed...')).toEqual(['progressive']);
    expect(findLeaningTalk('Something conservatives typically value.', 'conservative', 'A ruling.')).toEqual(['conservatives']);
    expect(findLeaningTalk('Given your values, watch this.', 'unspecified', 'A ruling.')).toEqual(['your values']);
  });

  it('allows words the story summary itself uses', () => {
    expect(findLeaningTalk("Canada's Conservatives lost the seat you vote in.", 'conservative', "Canada's Conservatives lost a byelection.")).toEqual([]);
  });

  it('does not flag "moderate" or "liberal" used as ordinary adjectives', () => {
    expect(findLeaningTalk('A moderate increase in rates and liberal use of overtime.', 'moderate', 'Rates rose.')).toEqual([]);
    expect(findLeaningTalk('A moderate increase.', 'liberal', 'Rates rose.')).toEqual([]);
    expect(findLeaningTalk('Moderate voters in your area...', 'moderate', 'Rates rose.')).toEqual(['moderate voters']);
  });

  it('only checks the reader\'s own leaning', () => {
    expect(findLeaningTalk('Progressives and conservatives disagree.', 'libertarian', 'A ruling.')).toEqual([]);
  });
});

describe('stripLeaningSentences', () => {
  it('drops only the sentences that slip', () => {
    const text = 'Rates hit your mortgage. That is a libertarian concern. Watch the March meeting.';
    expect(stripLeaningSentences(text, 'libertarian', 'Rates.')).toBe('Rates hit your mortgage. Watch the March meeting.');
  });
});
