import { POST } from '@/app/api/today+api';
import { NewsItem } from '@/types/news';
import { fetchCityNews } from '@/utils/serverNews';

const mockParse = jest.fn();

jest.mock('@anthropic-ai/sdk', () => {
  const actual = jest.requireActual('@anthropic-ai/sdk');
  const MockAnthropic = jest.fn().mockImplementation(() => ({ messages: { parse: mockParse } }));
  Object.setPrototypeOf(MockAnthropic, actual.default);
  return { __esModule: true, default: MockAnthropic };
});

jest.mock('@upstash/redis', () => ({ Redis: jest.fn() }));
jest.mock('@/utils/serverNews', () => ({ fetchCityNews: jest.fn() }));

const mockNews = fetchCityNews as jest.Mock;

let n = 0;
// Newest first, as fetchCityNews gives them.
const stories = (count: number): NewsItem[] =>
  Array.from({ length: count }, (_, i) => {
    const id = `story ${++n}`;
    return { id, title: `Today ${id}`, url: `https://example.com/${n}`, source: { name: 'KJZZ', type: 'rss' }, publishedAt: new Date(Date.now() - i * 60_000) };
  });

const request = (body: unknown, ip = `10.8.0.${++n % 250}`) =>
  new Request('http://localhost/api/today', { method: 'POST', headers: { 'x-forwarded-for': ip }, body: JSON.stringify(body) });
const ask = async () => (await POST(request({ region: 'phoenix' }))).json();

// Answers by which prompt is asking; relevance levels are keyed by title.
function claude({ picks, frontPage = [], levels = {}, failFact = '' }: { picks: number[]; frontPage?: number[]; levels?: Record<string, string>; failFact?: string }) {
  mockParse.mockImplementation(async (args: any) => {
    const text: string = args.messages[0].content;
    if (args.system.startsWith('You choose')) return { parsed_output: { picks, frontPage } };
    if (args.system.startsWith('You are a neutral')) {
      const title = text.match(/Title: (.*)/)![1];
      if (title === failFact) throw new Error('boom');
      return { parsed_output: { summary: `${title}.` } };
    }
    const title = text.match(/Article summary: (.*)\./)![1];
    const level = levels[title] ?? 'direct';
    return { parsed_output: { level, impact: level === 'none' ? 'This mostly matters to others.' : `Your ${title}.` } };
  });
}

describe('POST /api/today', () => {
  let day = 0;

  beforeEach(() => {
    process.env.ANTHROPIC_API_KEY = 'test-key';
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockParse.mockReset();
    mockNews.mockReset();
    // A new day each, so no test sees another's saved answer.
    jest.useFakeTimers({ now: new Date(Date.UTC(2027, 0, ++day * 3, 18)), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask', 'setTimeout'] });
  });

  afterEach(() => jest.useRealTimers());

  it('drops stories that do not touch people there and puts direct ones first', async () => {
    const news = stories(3);
    mockNews.mockResolvedValue(news);
    claude({ picks: [1, 2, 3], levels: { [news[0].title]: 'some', [news[1].title]: 'none' } });
    const body = await ask();
    expect(body.stories.map((s: any) => s.item.id)).toEqual([news[2].id, news[0].id]);
    expect(body.stories[0].relevance.impact).toBe(`Your ${news[2].title}.`);
  });

  it('shows at most three, and ignores impossible picks', async () => {
    const news = stories(4);
    mockNews.mockResolvedValue(news);
    claude({ picks: [99, 0, 1, 1, 2, 3, 4] });
    expect((await ask()).stories.map((s: any) => s.item.id)).toEqual(news.slice(0, 3).map(s => s.id));
  });

  it('ranks the biggest stories, separately from the picks', async () => {
    const news = stories(3);
    mockNews.mockResolvedValue(news);
    claude({ picks: [], frontPage: [3, 99, 1, 3] });
    expect((await ask()).frontPage).toEqual([news[2].id, news[0].id]);
  });

  it('pays once per city per day, however many readers and stories', async () => {
    mockNews.mockImplementation(async () => stories(2));
    claude({ picks: [] });
    const all = await Promise.all([ask(), ask(), ask()]);
    all.push(await ask());
    expect(mockParse).toHaveBeenCalledTimes(1);
    expect(all.every(body => Array.isArray(body.stories))).toBe(true);

    await POST(request({ region: 'miami' }));
    expect(mockParse).toHaveBeenCalledTimes(2);

    jest.setSystemTime(Date.now() + 24 * 60 * 60 * 1000);
    await ask();
    expect(mockParse).toHaveBeenCalledTimes(3);
  });

  it('keeps the good stories when one fails', async () => {
    const news = stories(2);
    mockNews.mockResolvedValue(news);
    claude({ picks: [1, 2], failFact: news[0].title });
    expect((await ask()).stories.map((s: any) => s.item.id)).toEqual([news[1].id]);
  });

  it('after a failure, waits before paying to try again', async () => {
    mockNews.mockResolvedValue(stories(1));
    mockParse.mockRejectedValue(new Error('boom'));
    expect((await POST(request({ region: 'phoenix' }))).status).toBe(502);
    expect((await POST(request({ region: 'phoenix' }))).status).toBe(502);
    expect(mockParse).toHaveBeenCalledTimes(1);

    jest.setSystemTime(Date.now() + 16 * 60 * 1000);
    claude({ picks: [] });
    expect((await POST(request({ region: 'phoenix' }))).status).toBe(200);
  });

  it('spends nothing when no news loads', async () => {
    mockNews.mockResolvedValue([]);
    expect((await POST(request({ region: 'phoenix' }))).status).toBe(502);
    expect(mockParse).not.toHaveBeenCalled();
  });

  it.each([[{}], [{ region: 'atlantis' }], [{ region: 'toString' }], [{ region: 4 }]])('rejects %j', async body => {
    expect((await POST(request(body))).status).toBe(400);
    expect(mockNews).not.toHaveBeenCalled();
  });

  it('rate-limits one IP', async () => {
    const statuses = [];
    for (let i = 0; i < 31; i++) statuses.push((await POST(request({ region: 'nope' }, '10.7.7.7'))).status);
    expect(statuses[29]).toBe(400);
    expect(statuses[30]).toBe(429);
  });
});
