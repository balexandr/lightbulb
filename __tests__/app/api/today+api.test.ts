import { POST } from '@/app/api/today+api';

const mockParse = jest.fn();

jest.mock('@anthropic-ai/sdk', () => {
  const actual = jest.requireActual('@anthropic-ai/sdk');
  const MockAnthropic = jest.fn().mockImplementation(() => ({ messages: { parse: mockParse } }));
  Object.setPrototypeOf(MockAnthropic, actual.default);
  return { __esModule: true, default: MockAnthropic };
});

jest.mock('@upstash/redis', () => ({ Redis: jest.fn() }));

let n = 0;
const story = () => ({ title: `Today story ${++n}`, source: { name: 'BBC' } });

function request(body: unknown, ip = `10.8.0.${++n % 250}`): Request {
  return new Request('http://localhost/api/today', { method: 'POST', headers: { 'x-forwarded-for': ip }, body: JSON.stringify(body) });
}

// Answers by which prompt is asking; relevance levels are keyed by title.
function claude({ picks, levels = {}, failFact = '' }: { picks: number[]; levels?: Record<string, string>; failFact?: string }) {
  mockParse.mockImplementation(async (args: any) => {
    const text: string = args.messages[0].content;
    if (args.system.startsWith('You choose')) return { parsed_output: { picks } };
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
  beforeEach(() => {
    process.env.ANTHROPIC_API_KEY = 'test-key';
    mockParse.mockReset();
  });

  const bucket = { region: 'phoenix', age: '25-34' };

  it('drops stories that do not touch the reader and puts direct ones first', async () => {
    const items = [story(), story(), story()];
    claude({ picks: [1, 2, 3], levels: { [items[0].title]: 'some', [items[1].title]: 'none' } });
    const body = await (await POST(request({ items, bucket }))).json();
    expect(body.stories.map((s: any) => s.index)).toEqual([2, 0]);
    expect(body.stories[0].relevance.impact).toBe(`Your ${items[2].title}.`);
  });

  it('shows at most three, and ignores impossible picks', async () => {
    const items = [story(), story(), story(), story()];
    claude({ picks: [99, 0, 1, 1, 2, 3, 4] });
    const body = await (await POST(request({ items, bucket }))).json();
    expect(body.stories.map((s: any) => s.index)).toEqual([0, 1, 2]);
  });

  it('caches the answer, even an empty one', async () => {
    const items = [story()];
    claude({ picks: [] });
    expect(await (await POST(request({ items, bucket }))).json()).toEqual({ stories: [] });
    await POST(request({ items, bucket }));
    expect(mockParse).toHaveBeenCalledTimes(1);
  });

  it('never uses political leaning or gender, even if sent', async () => {
    claude({ picks: [1] });
    await POST(request({ items: [story()], bucket: { ...bucket, stance: 'progressive', gender: 'woman' } }));
    const sent = mockParse.mock.calls.map(([args]) => args.messages[0].content).join('\n');
    expect(sent).not.toMatch(/progressive|woman/);
  });

  it('keeps the good stories when one fails, and does not cache that', async () => {
    const items = [story(), story()];
    claude({ picks: [1, 2], failFact: items[0].title });
    const body = await (await POST(request({ items, bucket }))).json();
    expect(body.stories.map((s: any) => s.index)).toEqual([1]);
    claude({ picks: [1, 2] });
    expect((await (await POST(request({ items, bucket }))).json()).stories).toHaveLength(2);
  });

  it('fails when every story fails', async () => {
    const items = [story()];
    claude({ picks: [1], failFact: items[0].title });
    expect((await POST(request({ items, bucket }))).status).toBe(502);
  });

  it('rejects bad requests', async () => {
    expect((await POST(request({ items: [], bucket }))).status).toBe(400);
    expect((await POST(request({ items: Array.from({ length: 17 }, story), bucket }))).status).toBe(400);
    expect((await POST(request({ items: [{ title: 'x' }], bucket }))).status).toBe(400);
    expect((await POST(request({ items: [story()] }))).status).toBe(400);
    expect(mockParse).not.toHaveBeenCalled();
  });

  it('rate-limits one IP', async () => {
    claude({ picks: [] });
    const statuses = [];
    for (let i = 0; i < 11; i++) statuses.push((await POST(request({ items: [story()], bucket }, '10.7.7.7'))).status);
    expect(statuses.slice(0, 10).every(s => s === 200)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});
