import { dropRememberedSports, dropUnfinishedSentence, findImpactProblems, isUnfinished } from './answerGuard';

describe('findImpactProblems', () => {
  it('passes a short, plain, finished answer', () => {
    expect(findImpactProblems('Your gas bill could rise 10.4% in spring 2027. Nothing is final yet.')).toEqual([]);
    expect(findImpactProblems('If you own a home as of January 1, you pay less.')).toEqual([]);
  });

  it.each([
    "This doesn't especially touch your stated region, age group, or political leaning.",
    'As a Phoenix resident, you pay for this.',
    'As someone in the 45-54 age range, you may know this custom.',
    "It's relevant to the general public.",
    'But the summary contains no information about Phoenix.',
  ])('catches robot phrasing: %s', text => {
    expect(findImpactProblems(text)).toHaveLength(1);
  });

  it('catches a run-on', () => {
    expect(findImpactProblems(`${'word '.repeat(60)}end.`)).toEqual(['cut it to 45 words or fewer']);
  });

  it('catches an answer cut off mid-sentence', () => {
    expect(findImpactProblems('You may have to interpret the vague')).toHaveLength(1);
  });
});

describe('isUnfinished / dropUnfinishedSentence', () => {
  it('accepts a closing quote or parenthesis after the period', () => {
    expect(isUnfinished('He said "no."')).toBe(false);
    expect(isUnfinished('It ends (for now).')).toBe(false);
  });

  it('keeps only the whole sentences', () => {
    expect(dropUnfinishedSentence('Rates rose 2.5% today. Lenders will interpret the vague ')).toBe('Rates rose 2.5% today.');
    expect(dropUnfinishedSentence('All done.')).toBe('All done.');
    expect(dropUnfinishedSentence('Only a fragment')).toBe('Only a fragment');
  });
});

describe('dropRememberedSports', () => {
  it('cuts a rule the summary never gives, and keeps one it does', () => {
    const text = 'The Phillies added Watson. He could join if he clears waivers. He throws 98.5 mph.';
    expect(dropRememberedSports(text, 'The Phillies drafted Watson.')).toBe('The Phillies added Watson. He throws 98.5 mph.');
    expect(dropRememberedSports(text, 'Watson is on waivers.')).toBe(text);
  });
});
