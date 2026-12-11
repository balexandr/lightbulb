import { fetchGames } from '@/utils/scoreFeeds';

const NOW = Date.parse('2026-12-13T20:00:00Z'); // 3pm Sunday in Philadelphia
const mockFetch = jest.fn();
const answer = (data: unknown[], headers: Record<string, string> = {}) =>
  mockFetch.mockResolvedValue({ ok: true, headers: new Headers(headers), json: async () => ({ data }) });

beforeEach(() => {
  mockFetch.mockReset();
  global.fetch = mockFetch as any;
  process.env.BALLDONTLIE_API_KEY = 'bdl';
  process.env.HIGHLIGHTLY_API_KEY = 'hl';
});

const nfl = (over: object = {}) => ({
  date: '2026-12-13T18:00:00.000Z',
  status: '2:11 - 4th',
  status_state: 'in_progress',
  home_team: { name: 'Eagles', full_name: 'Philadelphia Eagles' },
  visitor_team: { name: 'Colts', full_name: 'Indianapolis Colts' },
  home_team_score: 24,
  visitor_team_score: 17,
  ...over,
});
const nhl = (over: object = {}) => ({
  date: '2026-12-13T18:00:00.000Z',
  homeTeam: { name: 'Flyers', displayName: 'Philadelphia Flyers' },
  awayTeam: { name: 'Devils', displayName: 'New Jersey Devils' },
  state: { description: 'In progress', period: 2, score: { current: '3 - 1' } },
  ...over,
});

describe('fetchGames', () => {
  it('reads a football game in progress and checks again in a minute', async () => {
    answer([nfl()]);
    const found = await fetchGames('football', NOW);
    expect(found).toEqual({
      games: [{ sport: 'football', home: 'Philadelphia Eagles', away: 'Indianapolis Colts', homeShort: 'Eagles', awayShort: 'Colts', homeScore: 24, awayScore: 17, live: true, detail: '4th, 2:11' }],
      nextCheckMs: 60_000,
    });
    const [url, options] = mockFetch.mock.calls[0];
    expect(url).toContain('/nfl/v1/games?dates[]=2026-12-12&dates[]=2026-12-13&dates[]=2026-12-14');
    expect(options.headers.Authorization).toBe('bdl');
  });

  it.each([
    ['football', { status: 'Halftime' }, 'Halftime'],
    ['football', { status: 'In Progress' }, 'Live'],
    ['football', { status: '5:00 - OT' }, 'OT, 5:00'],
    ['football', { status: 'End of 3rd' }, 'End of 3rd'],
    ['football', { status: 'Final', status_state: 'final' }, 'Final'],
    ['basketball', { status: '4th Qtr', time: 'Q4 3:44', period: 4 }, '4th, 3:44'],
    ['basketball', { status: 'Halftime', time: 'Half', period: 2 }, 'Halftime'],
    ['basketball', { status: 'OT', time: '1:02', period: 5 }, 'OT, 1:02'],
  ] as const)('describes %s %j as %s', async (sport, over, detail) => {
    answer([nfl(over)]);
    expect((await fetchGames(sport, NOW))!.games[0].detail).toBe(detail);
  });

  it('reads baseball, which files its runs elsewhere', async () => {
    answer([
      nfl({ status: 'STATUS_IN_PROGRESS', period: 7, home_team: { name: 'Phillies', display_name: 'Philadelphia Phillies' }, visitor_team: undefined, away_team: { name: 'Mets', display_name: 'New York Mets' }, home_team_score: undefined, visitor_team_score: undefined, home_team_data: { runs: 5 }, away_team_data: { runs: 0 } }),
    ]);
    expect((await fetchGames('baseball', NOW))!.games[0]).toMatchObject({ home: 'Philadelphia Phillies', awayShort: 'Mets', homeScore: 5, awayScore: 0, detail: '7th inning' });
  });

  it("leaves out games that haven't started, were called off, ended yesterday or seem stuck", async () => {
    answer([
      nfl({ status_state: 'scheduled', date: '2026-12-14T01:00:00Z' }),
      nfl({ status_state: 'postponed' }),
      nfl({ status_state: 'final', date: '2026-12-13T01:00:00Z' }),
      nfl({ date: '2026-12-13T02:00:00Z' }),
      nfl({ home_team_score: null }),
    ]);
    expect((await fetchGames('football', NOW))!.games).toEqual([]);
  });

  it.each([
    ['2026-12-11T01:15:00Z', 'Thursday Night'],
    ['2026-11-26T18:00:00Z', 'Thursday Football'],
    ['2026-12-14T01:20:00Z', 'Sunday Night'],
    ['2026-12-13T21:25:00Z', undefined],
  ])('a football game at %s is national: %s', async (date, national) => {
    answer([nfl({ date })]);
    const found = await fetchGames('football', Date.parse(date) + 3_600_000);
    expect(found!.games[0].national).toBe(national);
  });

  it('survives a game with no date', async () => {
    answer([nfl({ date: null }), nfl({ date: undefined, status_state: 'final' })]);
    expect((await fetchGames('football', NOW))!.games).toEqual([]);
  });

  it('keeps a late final up past midnight, until the morning', async () => {
    const late = nfl({ status_state: 'final', date: '2026-12-14T03:00:00Z' });
    answer([late]);
    expect((await fetchGames('football', Date.parse('2026-12-14T07:00:00Z')))!.games).toHaveLength(1);
    expect((await fetchGames('football', Date.parse('2026-12-14T12:00:00Z')))!.games).toHaveLength(0);
  });

  it('reads hockey', async () => {
    answer([nhl(), nhl({ state: { description: 'End period', period: 1, score: { current: '0 - 0' } } }), nhl({ state: { description: 'Scheduled', score: {} } })], { 'x-ratelimit-requests-remaining': '90' });
    const found = await fetchGames('hockey', NOW);
    expect(found!.games).toMatchObject([
      { homeShort: 'Flyers', homeScore: 3, awayScore: 1, live: true, detail: '2nd period' },
      { homeScore: 0, awayScore: 0, detail: 'End of 1st' },
    ]);
    expect(found!.nextCheckMs).toBe(5 * 60_000);
  });

  it('asks hockey less often as the free requests run out', async () => {
    const every = async (left: string) => {
      answer([nhl()], { 'x-ratelimit-requests-remaining': left });
      return (await fetchGames('hockey', NOW))!.nextCheckMs / 60_000;
    };
    expect([await every('41'), await every('40'), await every('10'), await every('0')]).toEqual([5, 15, 60, 60]);
  });

  it('keeps only MLS from American soccer', async () => {
    const union = { ...nhl({ state: { description: 'Second half', score: { current: '2 - 1' } } }), homeTeam: { name: 'Philadelphia Union' }, awayTeam: { name: 'Inter Miami' } };
    answer([{ ...union, league: { name: 'Major League Soccer' } }, { ...union, league: { name: 'USL Championship' } }]);
    expect((await fetchGames('soccer', NOW))!.games).toMatchObject([{ home: 'Philadelphia Union', homeScore: 2, detail: 'Second half' }]);
  });

  it('waits for the next game, within reason', async () => {
    answer([nfl({ status_state: 'scheduled', date: new Date(NOW + 4 * 60_000).toISOString() })]);
    expect((await fetchGames('football', NOW))!.nextCheckMs).toBe(4 * 60_000);
    answer([]);
    expect((await fetchGames('football', NOW))!.nextCheckMs).toBe(10 * 60_000);
    expect((await fetchGames('hockey', NOW))!.nextCheckMs).toBe(60 * 60_000);
  });

  it('does nothing without a key, and throws when refused', async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 429 });
    await expect(fetchGames('football', NOW)).rejects.toThrow('429');
    mockFetch.mockClear();
    delete process.env.BALLDONTLIE_API_KEY;
    expect(await fetchGames('football', NOW)).toBeNull();
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
