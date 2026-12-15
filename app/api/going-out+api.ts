import { CITY_CENTERS } from '@/constants/cityCenters';
import { CLUBS, EVENT_FEEDS } from '@/constants/goingOutSources';
import { CITY_REGIONS, Region, RSSFeedConfig } from '@/constants/newsConfig';
import { rssParser } from '@/services/parsers/rssParser';
import { getClientIp } from '@/utils/clientIp';
import {
  Club,
  collapse,
  EventPick,
  fromClubPage,
  fromSeatGeek,
  fromTicketmaster,
  GoingOut,
  LocalEvent,
  parseQuizzo,
  QUIZZO_CSV_URL,
  QuizzoNight,
  SEATGEEK_TAXONOMIES,
  SeatGeekEvent,
  TicketmasterEvent,
} from '@/utils/goingOut';
import { RateLimiter } from '@/utils/rateLimiter';
import { createSharedCache } from '@/utils/sharedCache';

// What's on in a city this week: concerts and shows from SeatGeek (or
// Ticketmaster), clubs' own listings, the local papers' events stories, and
// in Philadelphia the reader-kept quizzo list. Fetched for every reader at
// once and kept a while, so it's a handful of calls a day per city. The
// app says which city, and nothing else.

const rateLimiter = new RateLimiter(60, 10 * 60 * 1000);

const EVENTS_MS = 6 * 60 * 60 * 1000;
// SeatGeek's terms forbid storing its listings systematically: an hour's
// cache only spares it the same question from every reader.
const SEATGEEK_MS = 60 * 60 * 1000;
const CLUB_MS = 6 * 60 * 60 * 1000;
const PICKS_MS = 3 * 60 * 60 * 1000;
const PICK_DAYS = 14;
const QUIZZO_MS = 12 * 60 * 60 * 1000;
const DAYS_AHEAD = 7;
const TIMEOUT_MS = 10000;
// Music, and arts & theatre (comedy included). Games are the Sports page's.
const SEGMENTS = ['KZFzniwnSyZfZ7v7nJ', 'KZFzniwnSyZfZ7v7na'];

const eventsCache = createSharedCache<LocalEvent[]>('going-out:events:', EVENTS_MS, 100);
const seatGeekCache = createSharedCache<LocalEvent[]>('going-out:seatgeek:', SEATGEEK_MS, 100);
const clubCache = createSharedCache<LocalEvent[]>('going-out:club:', CLUB_MS, 20);
const picksCache = createSharedCache<EventPick[]>('going-out:picks:', PICKS_MS, 20);
const quizzoCache = createSharedCache<QuizzoNight[]>('going-out:quizzo:', QUIZZO_MS, 2);
const inFlight = new Map<string, Promise<unknown>>();

// One fetch at a time per key, however many readers ask at once.
function once<T>(key: string, load: () => Promise<T>): Promise<T> {
  let loading = inFlight.get(key) as Promise<T> | undefined;
  if (!loading) {
    loading = load().finally(() => inFlight.delete(key));
    inFlight.set(key, loading);
  }
  return loading;
}

const isoSeconds = (date: Date) => `${date.toISOString().slice(0, 19)}Z`;

async function fetchTicketmaster(region: Region): Promise<LocalEvent[]> {
  const apiKey = process.env.TICKETMASTER_API_KEY;
  const center = CITY_CENTERS[region];
  if (!apiKey || !center) return [];
  const cached = await eventsCache.get(region);
  if (cached) return cached;
  return once(`events:${region}`, async () => {
    const now = new Date();
    const params = new URLSearchParams({
      apikey: apiKey,
      latlong: `${center.lat},${center.lng}`,
      radius: String(center.miles),
      unit: 'miles',
      segmentId: SEGMENTS.join(','),
      startDateTime: isoSeconds(now),
      endDateTime: isoSeconds(new Date(now.getTime() + DAYS_AHEAD * 24 * 60 * 60 * 1000)),
      sort: 'date,asc',
      size: '100',
      includeTBA: 'no',
      includeTBD: 'no',
      includeTest: 'no',
    });
    try {
      const response = await fetch(`https://app.ticketmaster.com/discovery/v2/events.json?${params}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!response.ok) throw new Error(`Ticketmaster answered ${response.status}`);
      const body: { _embedded?: { events?: TicketmasterEvent[] } } = await response.json();
      const events = fromTicketmaster(body._embedded?.events ?? []);
      await eventsCache.set(region, events);
      return events;
    } catch (error) {
      console.error(`Ticketmaster failed for ${region}:`, error);
      return [];
    }
  });
}

const utcSeconds = (date: Date) => date.toISOString().slice(0, 19);

async function fetchSeatGeek(region: Region, clientId: string): Promise<LocalEvent[]> {
  const center = CITY_CENTERS[region];
  if (!center) return [];
  const cached = await seatGeekCache.get(region);
  if (cached) return cached;
  return once(`seatgeek:${region}`, async () => {
    const now = new Date();
    const params = new URLSearchParams({
      client_id: clientId,
      lat: String(center.lat),
      lon: String(center.lng),
      range: `${center.miles}mi`,
      'datetime_utc.gte': utcSeconds(now),
      'datetime_utc.lte': utcSeconds(new Date(now.getTime() + DAYS_AHEAD * 24 * 60 * 60 * 1000)),
      sort: 'datetime_utc.asc',
      per_page: '100',
    });
    SEATGEEK_TAXONOMIES.forEach(name => params.append('taxonomies.name', name));
    try {
      const response = await fetch(`https://api.seatgeek.com/2/events?${params}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!response.ok) throw new Error(`SeatGeek answered ${response.status}`);
      const body: { events?: SeatGeekEvent[] } = await response.json();
      const events = fromSeatGeek(body.events ?? []);
      await seatGeekCache.set(region, events);
      return events;
    } catch (error) {
      console.error(`SeatGeek failed for ${region}:`, error);
      return [];
    }
  });
}

// SeatGeek when there's a key for it, else Ticketmaster, else none.
function fetchListings(region: Region): Promise<LocalEvent[]> {
  const seatGeek = process.env.SEATGEEK_CLIENT_ID;
  return seatGeek ? fetchSeatGeek(region, seatGeek) : fetchTicketmaster(region);
}

async function fetchClub(club: Club): Promise<LocalEvent[]> {
  const cached = await clubCache.get(club.url);
  if (cached) return cached;
  return once(`club:${club.url}`, async () => {
    try {
      const response = await fetch(club.url, { headers: { 'User-Agent': 'Lightbulb News App/1.0' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!response.ok) throw new Error(`${club.name} answered ${response.status}`);
      // A day past the week, so a copy kept for hours still covers it.
      const events = fromClubPage(await response.text(), club, new Date(), DAYS_AHEAD + 1);
      await clubCache.set(club.url, events);
      return events;
    } catch (error) {
      console.error(`${club.name} failed:`, error);
      return [];
    }
  });
}

async function fetchPicks(region: Region): Promise<EventPick[]> {
  const feeds = EVENT_FEEDS[region];
  if (!feeds?.length) return [];
  const cached = await picksCache.get(region);
  if (cached) return cached;
  return once(`picks:${region}`, async () => {
    const since = Date.now() - PICK_DAYS * 24 * 60 * 60 * 1000;
    const results = await Promise.allSettled(
      feeds.map(async feed => {
        const response = await fetch(feed.url, {
          headers: { 'User-Agent': 'Lightbulb News App/1.0', Accept: 'application/rss+xml, application/xml, text/xml, */*' },
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!response.ok) throw new Error(`${feed.outlet} events answered ${response.status}`);
        // Only the headline, link and picture are kept.
        const config = { name: feed.outlet, url: feed.url } as RSSFeedConfig;
        return rssParser.parseFeed(await response.text(), config).map(
          (item): EventPick => ({
            title: item.title,
            url: item.url,
            outlet: feed.outlet,
            ...(item.imageUrl?.startsWith('https://') ? { image: item.imageUrl } : {}),
            publishedAt: item.publishedAt.toISOString(),
          })
        );
      })
    );
    results.forEach(result => result.status === 'rejected' && console.error('Event picks failed:', result.reason?.message ?? result.reason));
    const picks = results
      .flatMap(result => (result.status === 'fulfilled' ? result.value : []))
      .filter(pick => pick.url.startsWith('https://') && Date.parse(pick.publishedAt) >= since)
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
    if (picks.length) await picksCache.set(region, picks);
    return picks;
  });
}

async function fetchQuizzo(): Promise<QuizzoNight[]> {
  const cached = await quizzoCache.get('philadelphia');
  if (cached) return cached;
  return once('quizzo', async () => {
    try {
      const response = await fetch(QUIZZO_CSV_URL, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!response.ok) throw new Error(`The quizzo sheet answered ${response.status}`);
      const nights = parseQuizzo(await response.text());
      if (nights.length > 0) await quizzoCache.set('philadelphia', nights);
      return nights;
    } catch (error) {
      console.error('Quizzo failed:', error);
      return [];
    }
  });
}

export async function GET(request: Request): Promise<Response> {
  const rateLimit = rateLimiter.check(getClientIp(request));
  if (rateLimit.limited) {
    return Response.json({ error: 'Too many requests.' }, { status: 429, headers: { 'Retry-After': String(rateLimit.retryAfterSeconds) } });
  }
  const region = new URL(request.url).searchParams.get('region') as Region;
  if (!CITY_REGIONS.includes(region)) {
    return Response.json({ error: 'A known city is required.' }, { status: 400 });
  }
  const clubs = CLUBS[region] ?? [];
  const [listings, clubEvents, picks, quizzo] = await Promise.all([
    fetchListings(region),
    Promise.all(clubs.map(fetchClub)),
    fetchPicks(region),
    region === 'philadelphia' ? fetchQuizzo() : Promise.resolve(undefined),
  ]);
  // The clubs' copies run long; the page is for this week.
  const until = new Date(Date.now() + DAYS_AHEAD * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const ownListed = clubEvents.flat().filter(event => event.date <= until);
  // A club's show sold on SeatGeek too is listed once, from the club.
  const clubShows = new Set(ownListed.map(event => `${event.name.toLowerCase()}|${event.date}`));
  const events = collapse([...listings.filter(event => !clubShows.has(`${event.name.toLowerCase()}|${event.date}`)), ...ownListed]);
  const answer: GoingOut = {
    events,
    ...(ownListed.length ? { clubs: clubs.filter((_, i) => clubEvents[i].some(event => event.date <= until)).map(club => club.name) } : {}),
    ...(picks.length ? { picks } : {}),
    ...(quizzo ? { quizzo } : {}),
  };
  return Response.json(answer);
}
