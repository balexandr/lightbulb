import AsyncStorage from '@react-native-async-storage/async-storage';

import { fetchAndSave, readSaved } from './savedFetch';

const ok = (data: unknown) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(data) } as Response);

describe('savedFetch', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('saves what it fetched, and reads it back while fresh enough', async () => {
    global.fetch = jest.fn(() => ok({ picks: [1] }));
    expect(await fetchAndSave('food:philadelphia', 'https://x/api/food')).toEqual({ picks: [1] });
    await new Promise(resolve => setImmediate(resolve));
    expect(await readSaved('food:philadelphia', 60_000)).toEqual({ picks: [1] });
    expect(await readSaved('food:philadelphia', 60_000, Date.now() + 120_000)).toBeNull();
    expect(await readSaved('food:boston', 60_000)).toBeNull();
  });

  it('keeps the saved copy when the request fails', async () => {
    global.fetch = jest.fn(() => ok({ a: 1 }));
    await fetchAndSave('k', 'https://x');
    await new Promise(resolve => setImmediate(resolve));
    global.fetch = jest.fn(() => Promise.resolve({ ok: false, status: 503 } as Response));
    await expect(fetchAndSave('k', 'https://x')).rejects.toThrow('503');
    expect(await readSaved('k', 60_000)).toEqual({ a: 1 });
  });

  it('gives up on a server that never answers', async () => {
    global.fetch = jest.fn((_url: unknown, init?: RequestInit) => new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted')))));
    await expect(fetchAndSave('k', 'https://x', 10)).rejects.toThrow('aborted');
  });
});
