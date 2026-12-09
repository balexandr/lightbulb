import { cleanHTML, extractDomain, simpleHash, toPlainSnippet } from './textUtils';

describe('cleanHTML', () => {
  it('strips tags', () => {
    expect(cleanHTML('<p>Hello <b>world</b></p>')).toBe('Hello world');
  });

  it('decodes named entities', () => {
    expect(cleanHTML('Tom &amp; Jerry &quot;show&quot;')).toBe('Tom & Jerry "show"');
  });

  it('decodes numeric entities', () => {
    expect(cleanHTML('&#8217;tis &#x2019;tis')).toBe('’tis ’tis');
  });

  it('trims surrounding whitespace', () => {
    expect(cleanHTML('  <p> spaced </p>  ')).toBe('spaced');
  });
});

describe('extractDomain', () => {
  it('strips the www prefix', () => {
    expect(extractDomain('https://www.bbc.co.uk/news/world')).toBe('bbc.co.uk');
  });

  it('keeps non-www hostnames as-is', () => {
    expect(extractDomain('https://techcrunch.com/feed/')).toBe('techcrunch.com');
  });

  it('returns empty string for unparseable URLs', () => {
    expect(extractDomain('not a url')).toBe('');
  });
});

describe('simpleHash', () => {
  it('is deterministic for the same input', () => {
    expect(simpleHash('https://example.com/a')).toBe(simpleHash('https://example.com/a'));
  });

  it('differs for different input', () => {
    expect(simpleHash('https://example.com/a')).not.toBe(simpleHash('https://example.com/b'));
  });

  it('never returns a negative-looking value', () => {
    expect(simpleHash('anything')).not.toMatch(/^-/);
  });
});

describe('toPlainSnippet', () => {
  it('strips HTML and collapses whitespace', () => {
    expect(toPlainSnippet('<p>The  rule\n dates to <b>1966</b>.</p>', 100)).toBe('The rule dates to 1966.');
  });

  it('leaves short text alone', () => {
    expect(toPlainSnippet('Short.', 10)).toBe('Short.');
  });

  it('cuts long text at a word boundary with an ellipsis', () => {
    const result = toPlainSnippet('one two three four five six seven', 20);
    expect(result).toBe('one two three four…');
    expect(result.length).toBeLessThanOrEqual(21);
  });

  it('hard-cuts a single unbroken run', () => {
    expect(toPlainSnippet('x'.repeat(30), 10)).toBe(`${'x'.repeat(10)}…`);
  });
});
