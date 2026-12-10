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

  it('sends city and age only, never leaning or gender', async () => {
    fetchMock.mockResolvedValue(ok([]));
    await todayService.getToday([item('a')], new Map(), bucket);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.bucket).toEqual({ age: '25-34', region: 'phoenix' });
  });

  it('returns the picked stories and stores their explanation for a later tap', async () => {
    fetchMock.mockResolvedValue(ok([{ index: 1, fact, relevance }, { index: 9, fact, relevance }]));
    const items = [item('a'), item('b')];
    expect(await todayService.getToday(items, new Map(), bucket)).toEqual([{ item: items[1], impact: 'Your bill may rise.' }]);
    const cached = await cacheService.getExplanation(items[1], { ...bucket, stance: 'unspecified', gender: 'unspecified' });
    expect(cached.fact).toEqual(fact);
    expect(cached.relevance).toEqual(relevance);
  });

  it('asks once, then reuses the answer, including an empty one', async () => {
    fetchMock.mockResolvedValue(ok([{ index: 0, fact, relevance }]));
    await todayService.getToday([item('a')], new Map(), bucket);
    const again = await todayService.getToday([item('z')], new Map(), bucket);
    expect(again).toEqual([{ item: item('a'), impact: 'Your bill may rise.' }]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('asks again for another city and when the answer is old', async () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 9, 8), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    fetchMock.mockResolvedValue(ok([]));
    await todayService.getToday([item('a')], new Map(), bucket);
    await todayService.getToday([item('a')], new Map(), { ...bucket, region: 'miami' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    jest.setSystemTime(new Date(2026, 11, 9, 17));
    await todayService.getToday([item('a')], new Map(), { ...bucket, region: 'miami' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('gives null, and keeps nothing, on failure', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 502 }).mockResolvedValueOnce(ok([]));
    expect(await todayService.getToday([item('a')], new Map(), bucket)).toBeNull();
    expect(await todayService.getToday([item('a')], new Map(), bucket)).toEqual([]);
  });
});
