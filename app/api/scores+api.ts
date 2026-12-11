import { Sport, SPORT_LABELS } from '@/constants/sports';
import { Game } from '@/types/scores';
import { getClientIp } from '@/utils/clientIp';
import { RateLimiter } from '@/utils/rateLimiter';
import { fetchGames } from '@/utils/scoreFeeds';

// Today's scores, for every reader from one request, so the free plans
// hold however many there are. The app picks out its own teams: it asks by
// sport, and never says which city.

// Each open app asks every minute, and phones can share an address.
const rateLimiter = new RateLimiter(600, 10 * 60 * 1000);

// How long scores outlive a service that stops answering.
const STALE_MS = 20 * 60 * 1000;
const RETRY_MS = 5 * 60 * 1000;

interface Held {
  games: Game[];
  fetchedAt: number;
  checkAt: number;
}
const held = new Map<Sport, Held>();
const inFlight = new Map<Sport, Promise<Game[]>>();

async function load(sport: Sport): Promise<Game[]> {
  const now = Date.now();
  const before = held.get(sport);
  try {
    const found = await fetchGames(sport, now);
    held.set(sport, { games: found?.games ?? [], fetchedAt: now, checkAt: now + (found?.nextCheckMs ?? RETRY_MS) });
  } catch (error) {
    console.error(`Scores failed for ${sport}:`, error);
    const games = before && now - before.fetchedAt < STALE_MS ? before.games : [];
    held.set(sport, { games, fetchedAt: before?.fetchedAt ?? 0, checkAt: now + RETRY_MS });
  }
  return held.get(sport)!.games;
}

function gamesFor(sport: Sport): Promise<Game[]> {
  const saved = held.get(sport);
  if (saved && Date.now() < saved.checkAt) return Promise.resolve(saved.games);
  let loading = inFlight.get(sport);
  if (!loading) {
    loading = load(sport).finally(() => inFlight.delete(sport));
    inFlight.set(sport, loading);
  }
  return loading;
}

export async function GET(request: Request): Promise<Response> {
  const rateLimit = rateLimiter.check(getClientIp(request));
  if (rateLimit.limited) {
    return Response.json({ error: 'Too many requests.' }, { status: 429, headers: { 'Retry-After': String(rateLimit.retryAfterSeconds) } });
  }
  const asked = new Set((new URL(request.url).searchParams.get('sports') ?? '').split(','));
  const sports = [...asked].filter((s): s is Sport => Object.hasOwn(SPORT_LABELS, s));
  if (sports.length === 0) return Response.json({ error: 'A known sport is required.' }, { status: 400 });
  return Response.json({ games: (await Promise.all(sports.map(gamesFor))).flat() });
}
