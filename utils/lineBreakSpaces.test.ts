import { splitAtLineBreaks } from './lineBreakSpaces';

const text = 'File by January 5, 2027 or pay more';
const key = 'by January 5, 2027';
const start = text.indexOf(key);

describe('splitAtLineBreaks', () => {
  it('keeps the whole phrase highlighted when it fits on one line', () => {
    expect(splitAtLineBreaks(text, key, start, [text])).toEqual([{ text: key, highlighted: true }]);
    expect(splitAtLineBreaks(text, key, start, [])).toEqual([{ text: key, highlighted: true }]);
  });

  it('leaves out the space where a line ends', () => {
    expect(splitAtLineBreaks(text, key, start, ['File by January ', '5, 2027 or pay more'])).toEqual([
      { text: 'by January', highlighted: true },
      { text: ' ', highlighted: false },
      { text: '5, 2027', highlighted: true },
    ]);
  });

  it('never changes the words, even with a shortened last line', () => {
    const runs = splitAtLineBreaks(text, key, start, ['File by', 'January', '5, 20…']);
    expect(runs.map(run => run.text).join('')).toBe(key);
    expect(runs.filter(run => !run.highlighted)).toHaveLength(2);
  });
});
