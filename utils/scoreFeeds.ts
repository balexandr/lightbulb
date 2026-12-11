import { Sport } from '@/constants/sports';
import { Game } from '@/types/scores';
import { editionDate } from '@/utils/regionTime';

// Today's games from two free services, whose terms both allow showing
// scores in an app. BALLDONTLIE (NFL, NBA, MLB): 5 requests a minute.
// Highlightly (NHL, MLS): 100 a day for each. Neither is official.

export interface SportGames {
  games: Game[];
  // How long before it's worth, and fair to the free plan, asking again.
  nextCheckMs: number;
}

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
// No game runs this long: one that claims to is stuck.
const LONGEST_GAME_MS = 8 * HOUR;

// Every field may be missing or null: this is someone else's data.
type Raw = any;

type Phase = 'upcoming' | 'live' | 'final' | 'off';
interface Parsed extends Game {
  phase: Phase;
  start: number;
}

const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;

// Quarter and clock, from whichever fields have them.
function quarterDetail(status: string, time: string, period?: number): string {
  const text = `${status} ${time}`;
  if (/half/i.test(status) && !/\d:\d/.test(text)) return 'Halftime';
  const named = /\b([1-4])(?:st|nd|rd|th)\b|\bQ([1-4])\b/i.exec(text);
  const quarter = /\b\d?OT\b|overtime/i.test(text) || (period ?? 0) > 4 ? 'OT' : named ? ordinal(Number(named[1] ?? named[2])) : period ? ordinal(period) : '';
  const clock = /\d{0,2}:\d\d(?:\.\d)?/.exec(text)?.[0] ?? '';
  if (/^end\b/i.test(status) && quarter) return `End of ${quarter}`;
  return [quarter, clock].filter(Boolean).join(', ') || 'Live';
}

const PHASES: Record<string, Phase> = { scheduled: 'upcoming', in_progress: 'live', delayed: 'live', suspended: 'live', final: 'final' };

function fromBallDontLie(sport: Sport, g: Raw): Parsed {
  const status = String(g.status ?? '');
  const visitor = g.visitor_team ?? g.away_team;
  const state = String(g.status_state ?? '');
  const phase = PHASES[state] ?? 'off';
  let detail = 'Live';
  if (phase === 'final') detail = 'Final';
  else if (state === 'delayed' || state === 'suspended') detail = 'Delayed';
  else if (sport === 'baseball') detail = g.period > 0 ? `${ordinal(g.period)} inning` : 'Live';
  else detail = quarterDetail(status, String(g.time ?? ''), g.period);
  return {
    sport,
    home: g.home_team?.full_name ?? g.home_team?.display_name ?? '',
    away: visitor?.full_name ?? visitor?.display_name ?? '',
    homeShort: g.home_team?.name ?? '',
    awayShort: visitor?.name ?? '',
    homeScore: g.home_team_score ?? g.home_team_data?.runs,
    awayScore: g.visitor_team_score ?? g.away_team_data?.runs,
    phase,
    live: phase === 'live',
    detail,
    start: Date.parse(g.datetime ?? g.date),
  };
}

const PERIOD_BREAKS: Record<string, string> = { 'Half time': 'Halftime', 'Break time': 'Extra time', Suspended: 'Delayed', Interrupted: 'Delayed', Penalties: 'Penalty kicks' };
const PLAYING = ['In progress', 'End period', 'First half', 'Second half', 'Half time', 'Extra time', 'Break time', 'Penalties', 'Suspended', 'Interrupted'];

// No clock: these are minutes old by the time anyone sees them.
function fromHighlightly(sport: Sport, g: Raw): Parsed {
  const said = String(g.state?.description ?? '');
  const phase: Phase = PLAYING.includes(said) ? 'live' : said.startsWith('Finished') ? 'final' : /^(Scheduled|Not started)$/.test(said) ? 'upcoming' : 'off';
  const [homeScore, awayScore] = String(g.state?.score?.current ?? '').split('-').map(n => (n.trim() ? Number(n) : NaN));
  const period = Number(g.state?.period) || 0;
  let detail = PERIOD_BREAKS[said] ?? said;
  if (phase === 'final') detail = 'Final';
  else if (sport === 'hockey' && said === 'End period') detail = period ? `End of ${ordinal(period)}` : 'Intermission';
  else if (said === 'In progress') detail = sport !== 'hockey' || !period ? 'Live' : period > 3 ? 'Overtime' : `${ordinal(period)} period`;
  return {
    sport,
    home: g.homeTeam?.displayName ?? g.homeTeam?.name ?? '',
    away: g.awayTeam?.displayName ?? g.awayTeam?.name ?? '',
    homeShort: g.homeTeam?.name ?? '',
    awayShort: g.awayTeam?.name ?? '',
    homeScore,
    awayScore,
    phase,
    live: phase === 'live',
    detail,
    start: Date.parse(g.date),
  };
}

async function getJson(url: string, headers: Record<string, string>): Promise<{ body: Raw; remaining: number | null }> {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`${new URL(url).hostname} said ${response.status}`);
  const left = response.headers.get('x-ratelimit-requests-remaining');
  return { body: await response.json(), remaining: left === null || Number.isNaN(Number(left)) ? null : Number(left) };
}

const BALLDONTLIE: Partial<Record<Sport, string>> = { football: 'nfl/v1', basketball: 'v1', baseball: 'mlb/v1' };

const dayOf = (ms: number) => editionDate('new-york', new Date(ms));

async function ballDontLie(sport: Sport, key: string, now: number): Promise<{ all: Parsed[]; liveEveryMs: number; idleMaxMs: number }> {
  // A night game can be filed under the next day, so ask for both sides.
  const dates = [-1, 0, 1].map(d => `dates[]=${dayOf(now + d * 24 * HOUR)}`).join('&');
  const { body } = await getJson(`https://api.balldontlie.io/${BALLDONTLIE[sport]}/games?${dates}&per_page=100`, { Authorization: key });
  return { all: (body.data ?? []).map((g: Raw) => fromBallDontLie(sport, g)), liveEveryMs: MINUTE, idleMaxMs: 10 * MINUTE };
}

async function highlightly(sport: Sport, key: string, now: number): Promise<{ all: Parsed[]; liveEveryMs: number; idleMaxMs: number }> {
  const when = `date=${dayOf(now)}&timezone=America/New_York`;
  const url = sport === 'hockey' ? `https://nhl.highlightly.net/matches?league=NHL&${when}` : `https://soccer.highlightly.net/matches?countryCode=US&${when}`;
  const { body, remaining } = await getJson(url, { 'x-rapidapi-key': key });
  const all = (body.data ?? [])
    .filter((g: Raw) => sport === 'hockey' || /^(MLS|Major League Soccer)$/i.test(g.league?.name ?? ''))
    .map((g: Raw) => fromHighlightly(sport, g));
  // Slower as the day's free requests run down, so they outlast its games.
  const liveEveryMs = remaining === null || (remaining > 10 && remaining <= 40) ? 15 * MINUTE : remaining > 40 ? 5 * MINUTE : HOUR;
  return { all, liveEveryMs, idleMaxMs: HOUR };
}

// What to call a football game that has the night, or day, to itself:
// anything but Sunday afternoon. Null for those.
function standalone(start: number): string | null {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'long', hour: '2-digit', hourCycle: 'h23' }).formatToParts(start);
  const day = parts.find(p => p.type === 'weekday')!.value;
  const night = Number(parts.find(p => p.type === 'hour')!.value) >= 19;
  return night ? `${day} Night` : day === 'Sunday' ? null : `${day} Football`;
}

// Null if the key for this sport isn't set.
export async function fetchGames(sport: Sport, now: number = Date.now()): Promise<SportGames | null> {
  const viaBallDontLie = sport in BALLDONTLIE;
  const key = (viaBallDontLie ? process.env.BALLDONTLIE_API_KEY : process.env.HIGHLIGHTLY_API_KEY)?.trim();
  if (!key) return null;
  const { all, liveEveryMs, idleMaxMs } = await (viaBallDontLie ? ballDontLie : highlightly)(sport, key, now);

  const games = all
    .filter(g => g.home && g.away && Number.isFinite(g.homeScore) && Number.isFinite(g.awayScore) && Number.isFinite(g.start))
    // A final stays up until the next morning's paper.
    .filter(g => (g.phase === 'live' && now - g.start < LONGEST_GAME_MS) || (g.phase === 'final' && dayOf(g.start) === dayOf(now)));
  const next = Math.min(...all.filter(g => g.phase === 'upcoming' && g.start > now).map(g => g.start - now));
  // One due by now but not marked started counts as started.
  const due = all.some(g => g.phase === 'upcoming' && g.start <= now && now - g.start < HOUR);
  return {
    games: games.sort((a, b) => b.start - a.start).map(({ phase, start, ...game }) => {
      const national = sport === 'football' && standalone(start);
      return national ? { ...game, national } : game;
    }),
    nextCheckMs: due || games.some(g => g.live) ? liveEveryMs : Math.max(liveEveryMs, Math.min(next, idleMaxMs)),
  };
}
