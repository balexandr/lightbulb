import {
  ARTICLE_TEXT_MAX_LENGTH,
  clearRobotsCache,
  extractArticleText,
  fetchArticleText,
  isFullTextHost,
  LIGHTBULB_USER_AGENT,
  parseRobots,
  robotsAllows,
} from './articleText';

const para = (text: string) => `<p>${text}</p>`;
// Shaped like a real outlet page: nav, a teaser rail, the story, a footer.
const story = (inner: string) =>
  `<html><head><title>Story</title></head><body>
   <nav><ul><li><a href="/">Home</a></li><li><a href="/news">News</a></li></ul></nav>
   <aside class="related"><h3>Related</h3><p>Related story teaser that should be ignored entirely.</p></aside>
   <main><article><h1>Council passes budget</h1><div class="story-body">${inner}</div></article></main>
   <footer><p>Footer paragraph outside the story body, copyright and contact.</p></footer></body></html>`;
const longParagraphs = Array.from(
  { length: 8 },
  (_, i) => para(`Paragraph ${i} of the story, with enough words and commas, to count as real reporting text in a reader view.`)
).join('');

describe('isFullTextHost', () => {
  it('allows only the listed outlets, over https', () => {
    expect(isFullTextHost('https://whyy.org/articles/a')).toBe(true);
    expect(isFullTextHost('https://www.billypenn.com/2026/12/08/x')).toBe(true);
    expect(isFullTextHost('https://www.wlrn.org/news/2026-12-09/x')).toBe(true);
    expect(isFullTextHost('https://ww2.kqed.org/news/x')).toBe(true);
    expect(isFullTextHost('http://whyy.org/articles/a')).toBe(false);
    expect(isFullTextHost('https://www.nytimes.com/2026/a.html')).toBe(false);
    expect(isFullTextHost('https://whyy.org.evil.com/a')).toBe(false);
    expect(isFullTextHost('not a url')).toBe(false);
  });
});

describe('robots.txt', () => {
  it('uses our own group when named, else *', () => {
    const rules = parseRobots('User-agent: *\nDisallow: /private\n\nUser-agent: LightbulbBot\nDisallow: /articles\n');
    expect(robotsAllows(rules, '/articles/x')).toBe(false);
    expect(robotsAllows(rules, '/private/x')).toBe(true);
  });

  it('falls back to the * group and respects longest-match Allow', () => {
    const rules = parseRobots('User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nDisallow: /wp-admin/\nAllow: /wp-admin/admin-ajax.php\n');
    expect(robotsAllows(rules, '/articles/x')).toBe(true);
    expect(robotsAllows(rules, '/wp-admin/x')).toBe(false);
    expect(robotsAllows(rules, '/wp-admin/admin-ajax.php')).toBe(true);
  });

  it('treats a blanket disallow as a refusal', () => {
    expect(robotsAllows(parseRobots('User-agent: *\nDisallow: /'), '/articles/x')).toBe(false);
  });
});

describe('extractArticleText', () => {
  it('keeps only the story paragraphs, not teasers, footers, or promo blurbs', () => {
    const text = extractArticleText(story(
      `${longParagraphs}<div class="inline-ad">${para('WHYY thanks our sponsors — become a WHYY sponsor')}</div>${para('Sign up for the Billy Penn newsletter today, it is free.')}<script>${para('script text')}</script>`
    ))!;

    expect(text).toContain('Paragraph 0 of the story');
    expect(text).toContain('Paragraph 5 of the story');
    expect(text).not.toMatch(/teaser|Footer|sponsor|newsletter|script text/);
  });

  it('decodes entities and strips inline tags', () => {
    const text = extractArticleText(story(`${longParagraphs}${para('Council&rsquo;s <a href="#">vote</a> was 9&ndash;8 on the measure today.')}`))!;
    expect(text).toContain('Council’s vote was 9–8 on the measure today.');
  });

  it('skips wire-service copy (the outlet allowing AI is not the wire service allowing it)', () => {
    const wire = para('INDIANAPOLIS (AP) — An Indiana man convicted in the killings was sentenced on Tuesday, officials said.');
    expect(extractArticleText(story(wire + longParagraphs))).toBeNull();
  });

  it('returns null with no story or too little text', () => {
    expect(extractArticleText('<html><body><p>no story here at all</p></body></html>')).toBeNull();
    expect(extractArticleText(story(para('Just one short paragraph of text here.')))).toBeNull();
  });

  it('caps very long stories', () => {
    const text = extractArticleText(story(para('word '.repeat(3000))))!;
    expect(text.length).toBeLessThanOrEqual(ARTICLE_TEXT_MAX_LENGTH + 1);
    expect(text.endsWith('…')).toBe(true);
  });
});

describe('fetchArticleText', () => {
  const originalFetch = global.fetch;
  const page = story(longParagraphs);

  function respond(routes: Record<string, () => Response>) {
    global.fetch = jest.fn(async (url: string) => {
      const route = routes[url];
      return route ? route() : new Response('missing', { status: 404 });
    }) as jest.Mock;
  }

  beforeEach(() => clearRobotsCache());
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('fetches an allowed story with our own User-Agent', async () => {
    respond({
      'https://whyy.org/robots.txt': () => new Response('User-agent: *\nDisallow: /wp-admin/'),
      'https://whyy.org/articles/a': () => new Response(page),
    });

    expect(await fetchArticleText('https://whyy.org/articles/a')).toContain('Paragraph 0');
    expect(global.fetch).toHaveBeenCalledWith(
      'https://whyy.org/articles/a',
      expect.objectContaining({ headers: expect.objectContaining({ 'User-Agent': LIGHTBULB_USER_AGENT }) })
    );
  });

  it('never fetches a host off the allowlist', async () => {
    respond({});
    expect(await fetchArticleText('https://www.nytimes.com/2026/a.html')).toBeNull();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('respects a robots.txt that blocks us, and caches the answer', async () => {
    respond({
      'https://whyy.org/robots.txt': () => new Response('User-agent: LightbulbBot\nDisallow: /'),
      'https://whyy.org/articles/a': () => new Response(page),
    });

    expect(await fetchArticleText('https://whyy.org/articles/a')).toBeNull();
    expect(await fetchArticleText('https://whyy.org/articles/b')).toBeNull();
    expect((global.fetch as jest.Mock).mock.calls.map(([u]) => u)).toEqual(['https://whyy.org/robots.txt']);
  });

  it('does not fetch when robots.txt cannot be read (other than a 404)', async () => {
    respond({ 'https://whyy.org/robots.txt': () => new Response('down', { status: 503 }) });
    expect(await fetchArticleText('https://whyy.org/articles/a')).toBeNull();
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('returns null on a network error instead of throwing', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('offline'));
    expect(await fetchArticleText('https://whyy.org/articles/a')).toBeNull();
  });
});
