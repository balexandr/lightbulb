import { firstSentence, splitKeyPhrase } from './keyPhrase';

describe('splitKeyPhrase', () => {
  it.each([
    ['If you use Pennie, you must pick a plan by December 15 or wait.', 'by December 15'],
    ['New rules take effect in January 2027 for you.', 'in January 2027'],
    ['Your bill could rise 10.4% next year.', '10.4%'],
    ['It adds $1,250 to your taxes.', '$1,250'],
    ["If you're renting in Philadelphia, your building may change.", "If you're renting in Philadelphia"],
    ['Nothing to mark here.', ''],
  ])('%s', (text, key) => {
    const split = splitKeyPhrase(text);
    expect(split.key).toBe(key);
    expect(split.before + split.key + split.after).toBe(text);
  });
});

it('keeps the first sentence without tripping on abbreviations', () => {
  expect(firstSentence('You must complete plan selections by December 15. About 50,000 people need more.')).toBe('You must complete plan selections by December 15.');
  expect(firstSentence('If you drive to work, the U.S. Senate vote could change your gas tax soon. More here.')).toBe('If you drive to work, the U.S. Senate vote could change your gas tax soon.');
  expect(firstSentence('Only one sentence')).toBe('Only one sentence');
});
