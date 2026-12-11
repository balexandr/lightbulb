import AsyncStorage from '@react-native-async-storage/async-storage';

import { newsService } from '@/services/newsService';

import { sportsService } from './sportsService';

const fetchFeed = jest.spyOn(newsService, 'fetchFeed');
const raw = (title: string, when = Date.now() - 60_000) => ({ id: title, title, url: `https://x.com/${encodeURIComponent(title)}`, source: { name: 'x', type: 'rss' as const }, publishedAt: new Date(when) });

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
});

describe('sportsService.getNews', () => {
  it('leaves out the teams turned off, and labels each story with its team', async () => {
    fetchFeed.mockImplementation(async (feed, keep) => keep!([raw(`${feed.name} story`)]));
    const items = await sportsService.getNews('philadelphia', ['Eagles', 'Sixers', 'Phillies', 'Union']);
    expect(fetchFeed.mock.calls.map(([feed]) => feed.name).sort()).toEqual(['Flyers Nitty Gritty', 'Philly Hockey Now', 'PhillyVoice Sports', 'Pro Hockey Rumors: Flyers']);
    expect(items.map(item => item.team)).toEqual(['Flyers', 'Flyers', 'Flyers']);
  });

  it('drops old, not-yet, and filler stories', async () => {
    fetchFeed.mockImplementation(async (feed, keep) =>
      feed.name === 'The Sixer Sense'
        ? keep!([raw('Sixers win'), raw('Old', Date.now() - 8 * 86400_000), raw('Later', Date.now() + 3600_000), raw('Game thread')])
        : []
    );
    expect((await sportsService.getNews('philadelphia')).map(i => i.title)).toEqual(['Sixers win']);
  });

  it('skips round-ups that are not plainly about the team', async () => {
    fetchFeed.mockImplementation(async (feed, keep) =>
      feed.name === 'Hoops Rumors: Sixers' ? keep!([raw('Injury Notes: Doncic, Reaves'), raw('Sixers Notes: Maxey, Embiid'), raw('Maxey Out Two Weeks')]) : []
    );
    expect((await sportsService.getNews('philadelphia')).map(i => i.title).sort()).toEqual(['Maxey Out Two Weeks', 'Sixers Notes: Maxey, Embiid']);
  });

  it('does not download again right away, unless told to', async () => {
    fetchFeed.mockResolvedValue([]);
    await sportsService.getNews('philadelphia', []);
    const first = fetchFeed.mock.calls.length;
    await sportsService.getNews('philadelphia', []);
    expect(fetchFeed).toHaveBeenCalledTimes(first);
    await sportsService.getNews('philadelphia', [], { force: true });
    expect(fetchFeed).toHaveBeenCalledTimes(first * 2);
  });

  it('shows the saved copy when a source fails', async () => {
    fetchFeed.mockImplementation(async (_feed, keep) => keep!([raw('Union win')]));
    await sportsService.getNews('philadelphia', []);
    fetchFeed.mockRejectedValue(new Error('offline'));
    expect((await sportsService.getNews('philadelphia', [], { force: true })).map(i => i.title)).toEqual(['Union win']);
  });

  it('has nothing for a city without teams yet', async () => {
    expect(await sportsService.getNews('midwest')).toEqual([]);
    expect(fetchFeed).not.toHaveBeenCalled();
  });
});
