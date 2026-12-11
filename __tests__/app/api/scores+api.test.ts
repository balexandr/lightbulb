const mockFetchGames = jest.fn();
jest.mock('@/utils/scoreFeeds', () => ({ fetchGames: (...args: unknown[]) => mockFetchGames(...args) }));
jest.mock('@/utils/clientIp', () => ({ getClientIp: () => 'ip' }));

const START = Date.parse('2026-12-13T20:00:00Z');
let GET: (request: Request) => Promise<Response>;
const ask = (sports: string) => GET(new Request(`http://localhost/api/scores?sports=${sports}`));
const games = async (sports: string) => (await (await ask(sports)).json()).games;

beforeEach(() => {
  jest.useFakeTimers({ now: START });
  jest.spyOn(console, 'error').mockImplementation(() => {});
  mockFetchGames.mockReset();
  jest.isolateModules(() => {
    ({ GET } = require('@/app/api/scores+api'));
  });
});
afterEach(() => jest.useRealTimers());

describe('/api/scores', () => {
  const eagles = { sport: 'football', home: 'Philadelphia Eagles' };

  it('rejects unknown sports', async () => {
    expect((await ask('curling,toString')).status).toBe(400);
  });

  it('asks the service once, for however many readers', async () => {
    mockFetchGames.mockResolvedValue({ games: [eagles], nextCheckMs: 60_000 });
    expect(await Promise.all([games('football'), games('football')])).toEqual([[eagles], [eagles]]);
    expect(await games('football,football')).toEqual([eagles]);
    expect(mockFetchGames).toHaveBeenCalledTimes(1);
    jest.setSystemTime(START + 60_000);
    await games('football');
    expect(mockFetchGames).toHaveBeenCalledTimes(2);
  });

  it('keeps the last scores through an outage, but not for long', async () => {
    mockFetchGames.mockResolvedValueOnce({ games: [eagles], nextCheckMs: 60_000 }).mockRejectedValue(new Error('429'));
    await games('football');
    jest.setSystemTime(START + 60_000);
    expect(await games('football')).toEqual([eagles]);
    jest.setSystemTime(START + 120_000);
    await games('football');
    expect(mockFetchGames).toHaveBeenCalledTimes(2);
    jest.setSystemTime(START + 25 * 60_000);
    expect(await games('football')).toEqual([]);
  });

  it('shows none for a league with no key', async () => {
    mockFetchGames.mockResolvedValue(null);
    expect(await games('hockey')).toEqual([]);
  });

  it('limits one caller', async () => {
    mockFetchGames.mockResolvedValue({ games: [], nextCheckMs: 60_000 });
    for (let i = 0; i < 600; i++) await ask('football');
    expect((await ask('football')).status).toBe(429);
  });
});
