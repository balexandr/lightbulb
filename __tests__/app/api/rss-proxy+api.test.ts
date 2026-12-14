import { RSS_FEEDS } from '@/constants/newsConfig';

import { GET } from '@/app/api/rss-proxy+api';

let ipCounter = 0;
function makeRequest(url: string, ip: string = `10.0.3.${++ipCounter}`): Request {
  return new Request(`http://localhost/api/rss-proxy?url=${encodeURIComponent(url)}`, {
    headers: { 'x-forwarded-for': ip },
  });
}

describe('GET /api/rss-proxy', () => {
  beforeEach(() => {
    global.fetch = jest.fn();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('returns 403 when no url is given', async () => {
    const response = await GET(new Request('http://localhost/api/rss-proxy', { headers: { 'x-forwarded-for': `10.0.3.${++ipCounter}` } }));
    expect(response.status).toBe(403);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('returns 403 for a URL that is not one of our known feeds', async () => {
    const response = await GET(makeRequest('https://evil.example.com/internal-admin'));
    expect(response.status).toBe(403);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('fetches and passes through an allowlisted RSS feed URL', async () => {
    const feedUrl = RSS_FEEDS[0].url;
    (global.fetch as jest.Mock).mockImplementation(async () => new Response('<rss>ok</rss>', { status: 200, headers: { 'content-type': 'application/rss+xml' } }));

    const response = await GET(makeRequest(feedUrl));

    expect(global.fetch).toHaveBeenCalledWith(feedUrl, expect.objectContaining({ headers: expect.any(Object) }));
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('<rss>ok</rss>');
    expect(response.headers.get('content-type')).toBe('application/rss+xml');
  });

  it('fetches and passes through an allowlisted Reddit URL', async () => {
    const redditUrl = 'https://www.reddit.com/r/worldnews/hot.json?limit=25';
    (global.fetch as jest.Mock).mockImplementation(async () => new Response('{"data":{"children":[]}}', { status: 200, headers: { 'content-type': 'application/json' } }));

    const response = await GET(makeRequest(redditUrl));

    expect(response.status).toBe(200);
    expect(await response.text()).toBe('{"data":{"children":[]}}');
  });

  it('returns 502 when the upstream fetch fails', async () => {
    (global.fetch as jest.Mock).mockRejectedValue(new Error('upstream down'));

    const response = await GET(makeRequest(RSS_FEEDS[0].url));
    expect(response.status).toBe(502);
  });

  it('rate-limits after the per-IP threshold is exceeded', async () => {
    (global.fetch as jest.Mock).mockImplementation(async () => new Response('ok', { status: 200, headers: { 'content-type': 'application/rss+xml' } }));

    const ip = `10.0.3.${++ipCounter}`;
    for (let i = 0; i < 300; i++) {
      const response = await GET(makeRequest(RSS_FEEDS[0].url, ip));
      expect(response.status).toBe(200);
    }

    const limited = await GET(makeRequest(RSS_FEEDS[0].url, ip));
    expect(limited.status).toBe(429);
  });

  it("serves what it fetched so it can't run as a page of ours", async () => {
    (global.fetch as jest.Mock).mockImplementation(async () => new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } }));
    const response = await GET(makeRequest('https://www.bbc.com/news/some-article'));
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('content-security-policy')).toContain('sandbox');
  });

  it('refuses a redirect to a site that is not allowed', async () => {
    (global.fetch as jest.Mock).mockImplementation(async () => {
      const response = new Response('<html></html>', { status: 200 });
      Object.defineProperty(response, 'url', { value: 'http://169.254.169.254/latest/meta-data' });
      return response;
    });
    const response = await GET(makeRequest('https://www.bbc.com/news/some-article'));
    expect(response.status).toBe(403);
  });

  it('refuses a page too big to be news, without reading all of it', async () => {
    const chunk = new Uint8Array(1024 * 1024);
    let sent = 0;
    const body = new ReadableStream({
      pull(controller) {
        sent += 1;
        if (sent > 50) controller.close();
        else controller.enqueue(chunk);
      },
    });
    (global.fetch as jest.Mock).mockImplementation(async () => new Response(body, { status: 200 }));
    const response = await GET(makeRequest('https://www.bbc.com/news/some-article'));
    expect(response.status).toBe(413);
    expect(sent).toBeLessThan(10);
  });

  it('is switched off in production while the web app is hidden', async () => {
    const env = process.env;
    process.env = { ...env, NODE_ENV: 'production', SHOW_WEB_APP: undefined };
    try {
      const response = await GET(makeRequest(RSS_FEEDS[0].url));
      expect(response.status).toBe(404);
      expect(global.fetch).not.toHaveBeenCalled();
    } finally {
      process.env = env;
    }
  });

  describe('trusted-domain article pages (for OG-image scraping)', () => {
    it('allows an https article URL on a TRUSTED_NEWS_DOMAINS host, even though the exact URL is unknown ahead of time', async () => {
      (global.fetch as jest.Mock).mockImplementation(async () => new Response('<html><head><meta property="og:image" content="https://techcrunch.com/photo.jpg"/></head></html>', { status: 200, headers: { 'content-type': 'text/html' } }));

      const response = await GET(makeRequest('https://techcrunch.com/2026/09/22/some-article/'));

      expect(response.status).toBe(200);
      expect(await response.text()).toContain('og:image');
    });

    it('allows a subdomain of a trusted domain', async () => {
      (global.fetch as jest.Mock).mockImplementation(async () => new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } }));

      const response = await GET(makeRequest('https://www.bbc.com/news/some-article'));
      expect(response.status).toBe(200);
    });

    it('rejects a domain that merely contains a trusted domain as a substring', async () => {
      const response = await GET(makeRequest('https://not-techcrunch.com/phishing'));
      expect(response.status).toBe(403);
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('rejects a non-https URL even on a trusted domain', async () => {
      const response = await GET(makeRequest('http://techcrunch.com/insecure'));
      expect(response.status).toBe(403);
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('rejects an untrusted domain entirely', async () => {
      const response = await GET(makeRequest('https://random-blog.example.com/post'));
      expect(response.status).toBe(403);
      expect(global.fetch).not.toHaveBeenCalled();
    });
  });
});
