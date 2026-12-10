import AsyncStorage from '@react-native-async-storage/async-storage';

import { NewsItem } from '@/types/news';

import { cacheService } from './cacheService';
import { PreferenceBucket } from './preferencesService';
import { todayService } from './todayService';

const item = (id: string): NewsItem => ({
  id, title: `Story ${id}`, url: `https://kjzz.org/${id}`, source: { name: 'KJZZ', type: 'rss' }, publishedAt: new Date('2026-12-09T18:00:00Z'),
});
const bucket: PreferenceBucket = { age: '25-34', region: 'phoenix', stance: 'progressive', gender: 'woman' };
const fact = { summary: 'A fact.' };
const relevance = { impact: 'Your bill may rise.', level: 'direct' as const };
const ok = (stories: unknown) => ({ ok: true, json: async () => ({ stories }) });

describe('todayService', () => {
  const fetchMock = jest.fn();

  beforeEach(async () => {
    fetchMock.mockReset();
    global.fetch = fetchMock as any;
    await AsyncStorage.clear();
  });

  afterEach(() => jest.useRealTimers());

  it('sends the city and nothing else', async () => {
    fetchMock.mockResolvedValue(ok([]));
    await todayService.getToday(bucket);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).toEqual({ region: 'phoenix' });
  });

  it('returns the picked stories and stores their explanation for a later tap', async () => {
    fetchMock.mockResolvedValue(ok([{ item: item('b'), fact, relevance }]));
    expect(await todayService.getToday(bucket)).toEqual([{ item: item('b'), impact: 'Your bill may rise.' }]);
    const cached = await cacheService.getExplanation(item('b'), bucket);
    expect(cached.fact).toEqual(fact);
    expect(cached.relevance).toEqual(relevance);
  });

  it('asks once, then reuses the answer, including an empty one', async () => {
    fetchMock.mockResolvedValue(ok([{ item: item('a'), fact, relevance }]));
    await todayService.getToday(bucket);
    const again = await todayService.getToday(bucket);
    expect(again).toEqual([{ item: item('a'), impact: 'Your bill may rise.' }]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('asks again for another city and when the answer is old', async () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 9, 8), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    fetchMock.mockResolvedValue(ok([]));
    await todayService.getToday(bucket);
    await todayService.getToday({ ...bucket, region: 'miami' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    jest.setSystemTime(new Date(2026, 11, 9, 17));
    await todayService.getToday({ ...bucket, region: 'miami' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('keeps the front page for the same city only', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ stories: [], frontPage: ['b', 'a'] }) });
    expect(await todayService.getFrontPage(bucket)).toEqual([]);
    await todayService.getToday(bucket);
    expect(await todayService.getFrontPage(bucket)).toEqual(['b', 'a']);
    expect(await todayService.getFrontPage({ ...bucket, region: 'miami' })).toEqual([]);
  });

  it('shares one request between two asks at once', async () => {
    fetchMock.mockResolvedValue(ok([]));
    await Promise.all([todayService.getToday(bucket), todayService.getToday(bucket)]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('gives null, and keeps nothing, on failure', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 502 }).mockResolvedValueOnce(ok([]));
    expect(await todayService.getToday(bucket)).toBeNull();
    expect(await todayService.getToday(bucket)).toEqual([]);
  });
});
