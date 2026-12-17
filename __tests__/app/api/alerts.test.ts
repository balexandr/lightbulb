import { POST as registerPOST } from '@/app/api/alerts+api';
import { POST as sendPOST } from '@/app/api/send-alerts+api';
import * as alertStore from '@/utils/alertStore';
import { sendPush } from '@/utils/expoPush';
import { fetchCityNews } from '@/utils/serverNews';
import { fetchAlerts } from '@/utils/serverWeather';
import { findAffecting } from '@/utils/todayPicker';

jest.mock('@upstash/redis', () => ({ Redis: jest.fn() }));
jest.mock('@/utils/expoPush', () => ({ sendPush: jest.fn() }));
jest.mock('@/utils/serverNews', () => ({ fetchCityNews: jest.fn() }));
jest.mock('@/utils/serverWeather', () => ({ fetchAlerts: jest.fn() }));
jest.mock('@/utils/todayPicker', () => ({ findAffecting: jest.fn() }));

const mockPush = sendPush as jest.Mock;
const mockNews = fetchCityNews as jest.Mock;
const mockFind = findAffecting as jest.Mock;
const mockWeather = fetchAlerts as jest.Mock;

const TOKEN = 'ExponentPushToken[abcdefghij1234567890]';
const store = {
  subscribe: jest.fn(), unsubscribe: jest.fn(), subscribers: jest.fn(),
  claimDay: jest.fn(), releaseDay: jest.fn(), alerted: jest.fn(), markAlerted: jest.fn(),
};

let n = 0;
const post = (path: string, body?: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://localhost${path}`, { method: 'POST', headers: { 'x-forwarded-for': `10.5.0.${++n}`, ...headers }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, 'info').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(alertStore, 'getAlertStore').mockReturnValue(store);
  process.env.ALERT_CRON_SECRET = 's3cret';
  process.env.ANTHROPIC_API_KEY = 'test-key';
  store.subscribe.mockResolvedValue(true);
  store.releaseDay.mockResolvedValue(undefined);
});

describe('POST /api/alerts', () => {
  it('saves a phone and its city', async () => {
    expect((await registerPOST(post('/api/alerts', { token: TOKEN, region: 'phoenix' }))).status).toBe(200);
    expect(store.subscribe).toHaveBeenCalledWith(TOKEN, 'phoenix');
  });

  it('forgets a phone, even once alerts are switched off', async () => {
    delete process.env.ALERT_CRON_SECRET;
    expect((await registerPOST(post('/api/alerts', { token: TOKEN, region: null }))).status).toBe(200);
    expect(store.unsubscribe).toHaveBeenCalledWith([TOKEN]);
  });

  it('takes no one on while alerts are off', async () => {
    delete process.env.ALERT_CRON_SECRET;
    expect((await registerPOST(post('/api/alerts', { token: TOKEN, region: 'phoenix' }))).status).toBe(503);
    expect(store.subscribe).not.toHaveBeenCalled();
  });

  it.each([[{ token: 'nope', region: 'phoenix' }], [{ token: TOKEN, region: 'midwest' }], [{ token: TOKEN }]])('rejects %j', async body => {
    expect((await registerPOST(post('/api/alerts', body))).status).toBe(400);
  });
});

describe('POST /api/send-alerts', () => {
  const auth = { authorization: 'Bearer s3cret' };
  const item = (id: string, hoursOld = 1) => ({
    id, title: `Story ${id}`, url: `https://kjzz.org/${id}`, source: { name: 'KJZZ', type: 'rss' }, publishedAt: new Date(Date.now() - hoursOld * 3600_000),
  });
  const story = (index: number, level: string) => ({ index, fact: { summary: 'x' }, relevance: { impact: 'Your bill may rise.', level } });

  beforeEach(() => {
    // 8:17 a.m. in Phoenix.
    jest.useFakeTimers({ now: new Date('2026-12-09T15:17:00Z'), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask', 'setTimeout'] });
    store.subscribers.mockResolvedValue(new Map([['phoenix', [TOKEN]]]));
    store.claimDay.mockResolvedValue(true);
    store.alerted.mockResolvedValue([]);
    mockNews.mockResolvedValue([item('a'), item('b')]);
    mockFind.mockResolvedValue({ stories: [story(1, 'direct')], failures: [] });
    mockPush.mockResolvedValue({ sent: 1, gone: [] });
    mockWeather.mockResolvedValue([]);
  });

  it('sends a serious weather warning first, once, and spends nothing on AI for it', async () => {
    const warning = { id: 'nws-1', event: 'Extreme Heat Warning', severity: 'Extreme', instruction: 'Drink plenty of fluids and stay in air conditioning. Check on neighbors.' };
    mockWeather.mockResolvedValue([{ id: 'nws-0', event: 'Air Quality Alert', severity: 'Moderate' }, warning]);
    expect((await sendPOST(post('/api/send-alerts', undefined, auth))).status).toBe(200);
    expect(mockPush).toHaveBeenCalledWith([TOKEN], { title: 'Phoenix: Extreme Heat Warning', body: 'Drink plenty of fluids and stay in air conditioning.', data: { kind: 'weather' } });
    expect(store.markAlerted).toHaveBeenCalledWith('phoenix', 'weather:nws-1');
    expect(mockFind).not.toHaveBeenCalled();

    mockPush.mockClear();
    store.alerted.mockResolvedValue(['weather:nws-1']);
    await sendPOST(post('/api/send-alerts', undefined, auth));
    expect(mockPush).toHaveBeenCalledWith([TOKEN], expect.objectContaining({ title: 'Phoenix: what affects you today' }));
  });

  afterEach(() => jest.useRealTimers());

  const run = async () => (await sendPOST(post('/api/send-alerts', undefined, auth))).json();

  it('sends the story that affects the city', async () => {
    expect(await run()).toEqual({ results: { phoenix: 'sent' } });
    expect(mockPush).toHaveBeenCalledWith([TOKEN], { title: 'Phoenix: what affects you today', body: 'Your bill may rise.', data: { url: 'https://kjzz.org/b' } });
    expect(store.markAlerted).toHaveBeenCalledWith('phoenix', 'https://kjzz.org/b');
  });

  it('refuses anyone without the secret', async () => {
    expect((await sendPOST(post('/api/send-alerts'))).status).toBe(401);
    expect((await sendPOST(post('/api/send-alerts', undefined, { authorization: 'Bearer wrong' }))).status).toBe(401);
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('stays quiet, and does not retry, when nothing plainly affects people', async () => {
    mockFind.mockResolvedValue({ stories: [story(0, 'some')], failures: [] });
    expect(await run()).toEqual({ results: { phoenix: 'nothing' } });
    expect(mockPush).not.toHaveBeenCalled();
    expect(store.releaseDay).not.toHaveBeenCalled();
  });

  it('never sends twice in a day, or the same story twice', async () => {
    store.claimDay.mockResolvedValueOnce(false);
    expect(await run()).toEqual({ results: { phoenix: 'already' } });
    store.alerted.mockResolvedValue(['https://kjzz.org/a']);
    await run();
    expect(mockFind.mock.calls[0][1].map((i: any) => i.title)).toEqual(['Story b']);
  });

  it('spends nothing on a city with no subscribers or where it is not morning', async () => {
    store.subscribers.mockResolvedValue(new Map());
    expect(await run()).toEqual({ results: {} });
    jest.setSystemTime(new Date('2026-12-09T23:17:00Z'));
    store.subscribers.mockResolvedValue(new Map([['phoenix', [TOKEN]]]));
    expect(await run()).toEqual({ results: {} });
    expect(mockNews).not.toHaveBeenCalled();
  });

  it('leaves out stories over a day and a half old', async () => {
    mockNews.mockResolvedValue([item('a', 40), item('b')]);
    await run();
    expect(mockFind.mock.calls[0][1].map((i: any) => i.title)).toEqual(['Story b']);
  });

  it('lets the next run retry when the news did not load', async () => {
    mockNews.mockResolvedValue([]);
    expect(await run()).toEqual({ results: { phoenix: 'failed' } });
    expect(store.releaseDay).toHaveBeenCalledWith('phoenix', '2026-12-09');
  });

  it('never retries once something may have gone out', async () => {
    store.unsubscribe.mockRejectedValueOnce(new Error('down'));
    await run();
    expect(store.releaseDay).not.toHaveBeenCalled();
  });

  it('forgets phones that are gone', async () => {
    mockPush.mockResolvedValue({ sent: 0, gone: [TOKEN] });
    await run();
    expect(store.unsubscribe).toHaveBeenCalledWith([TOKEN]);
  });
});
