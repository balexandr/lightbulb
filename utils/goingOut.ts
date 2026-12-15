// The Going Out page: concerts and shows, quizzo nights, and the local
// papers' own picks. Shared by the server route and the app.

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export interface LocalEvent {
  id: string;
  name: string;
  // The city's own date and time.
  date: string;
  time?: string;
  venue?: string;
  url: string;
  image?: string;
  kind?: string;
  // The same show on other nights this week.
  moreDates?: number;
  // Where the listing came from, for the credit the page owes it.
  source?: EventSource;
}

export type EventSource = 'ticketmaster' | 'seatgeek' | 'club';

// A local paper's story about something on: a headline and its link.
export interface EventPick {
  title: string;
  url: string;
  outlet: string;
  image?: string;
  publishedAt: string;
}

export interface QuizzoNight {
  bar: string;
  day: Weekday;
  time?: string;
  neighborhood?: string;
  prize?: string;
  host?: string;
  // Only some weeks, as the sheet says it: "1st & 3rd", "last".
  weeks?: string;
  note?: string;
  // Past the city line: listed after the city's own.
  suburbs: boolean;
}

export interface GoingOut {
  events: LocalEvent[];
  quizzo?: QuizzoNight[];
  picks?: EventPick[];
  // The clubs whose own listings are among the events, by name.
  clubs?: string[];
}

// The reader-kept list of Philadelphia's quizzo nights.
export const QUIZZO_SHEET_ID = '131-7lOU-7KsemJW_aXx1ecWNCwfub-Ziq7AeAjVAm5c';
export const QUIZZO_SHEET_URL = `https://docs.google.com/spreadsheets/d/${QUIZZO_SHEET_ID}/htmlview`;
export const QUIZZO_CSV_URL = `https://docs.google.com/spreadsheets/d/${QUIZZO_SHEET_ID}/export?format=csv`;

// Quoted fields, doubled quotes, and line breaks inside quotes.
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const clean = (value: string | undefined) => {
  const text = (value ?? '').replace(/\s+/g, ' ').trim();
  return text || undefined;
};

// "Wednesdday", "Thursday (2nd, 4th)", "Monday (1st)": the day, and which weeks.
function readDay(value: string): { day: Weekday; weeks?: string } | null {
  const text = value.trim();
  const day = WEEKDAYS.find(name => text.toLowerCase().startsWith(name.slice(0, 3).toLowerCase()));
  if (!day) return null;
  const weeks = text.match(/\(([^)]+)\)/)?.[1]?.trim();
  return { day, ...(weeks ? { weeks } : {}) };
}

// "7:00:00 PM" → "7:00 PM"; anything else as it was. Quizzo is an evening
// thing, so a morning time is the sheet's slip.
function readTime(value: string): string | undefined {
  const match = value.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*([AP]M)$/i);
  if (!match) return clean(value);
  const hour = Number(match[1]);
  const half = match[3].toUpperCase() === 'AM' && hour >= 1 && hour <= 11 ? 'PM' : match[3].toUpperCase();
  return `${hour}:${match[2]} ${half}`;
}

// "1st & 3rd" → "1st & 3rd Wednesdays"; "alt", "varies" → "Some Wednesdays".
export function whichWeeks(night: QuizzoNight): string | undefined {
  if (!night.weeks) return undefined;
  if (/^(alt|varies|some)/i.test(night.weeks)) return `Some ${night.day}s`;
  if (/^monthly$/i.test(night.weeks)) return `One ${night.day} a month`;
  return `${night.weeks.replace(/^\w/, c => c.toUpperCase())} ${night.day}${/last/i.test(night.weeks) ? ' of the month' : 's'}`;
}

// The sheet's columns are found by their headings, so moving one doesn't
// break it; the rows under "Suburbs and New Jersey" are out of town.
export function parseQuizzo(csv: string): QuizzoNight[] {
  const rows = parseCsv(csv);
  const headingAt = rows.findIndex(row => row.some(cell => cell.trim() === 'Day') && row.some(cell => cell.trim() === 'Time'));
  if (headingAt < 0) return [];
  const heading = rows[headingAt].map(cell => cell.trim().toLowerCase());
  const column = (name: string) => heading.indexOf(name);
  const at = { time: column('time'), day: column('day'), neighborhood: column('neighborhood'), prize: column('prize'), host: column('host'), notes: column('notes') };
  // The bar is the column just before Time.
  const barAt = at.time - 1;
  if (at.day < 0 || barAt < 0) return [];

  const nights: QuizzoNight[] = [];
  let suburbs = false;
  for (const row of rows.slice(headingAt + 1)) {
    if (row.some(cell => /suburbs|new jersey/i.test(cell)) && !clean(row[at.day])) {
      suburbs = true;
      continue;
    }
    const bar = clean(row[barAt]);
    const when = readDay(row[at.day] ?? '');
    if (!bar || !when) continue;
    nights.push({
      bar,
      day: when.day,
      ...(when.weeks ? { weeks: when.weeks } : {}),
      time: readTime(row[at.time] ?? ''),
      neighborhood: clean(row[at.neighborhood]),
      prize: clean(row[at.prize]),
      host: clean(row[at.host]),
      note: clean(row[at.notes]),
      suburbs,
    });
  }
  return nights.map(night => Object.fromEntries(Object.entries(night).filter(([, value]) => value !== undefined)) as unknown as QuizzoNight);
}

// Minutes past midnight, for putting the night in order. Unknown times last.
export function minutesOf(time: string | undefined): number {
  const match = time?.match(/^(\d{1,2}):(\d{2})\s*([AP]M)$/i);
  if (!match) return 24 * 60;
  const hour = (Number(match[1]) % 12) + (match[3].toUpperCase() === 'PM' ? 12 : 0);
  return hour * 60 + Number(match[2]);
}

// That night's quizzo: the city's first, then out of town, each by time.
export function quizzoOn(nights: QuizzoNight[], day: Weekday): QuizzoNight[] {
  return nights
    .filter(night => night.day === day)
    .sort((a, b) => Number(a.suburbs) - Number(b.suburbs) || minutesOf(a.time) - minutesOf(b.time) || a.bar.localeCompare(b.bar));
}

// The next night there's any, starting from `day`.
export function nextQuizzoDay(nights: QuizzoNight[], day: Weekday): Weekday | null {
  const start = WEEKDAYS.indexOf(day);
  for (let step = 0; step < 7; step++) {
    const next = WEEKDAYS[(start + step) % 7];
    if (nights.some(night => night.day === next)) return next;
  }
  return null;
}

// --- Ticketmaster ---

interface TicketmasterImage {
  url: string;
  ratio?: string;
  width?: number;
}

export interface TicketmasterEvent {
  id: string;
  name: string;
  url?: string;
  images?: TicketmasterImage[];
  dates?: { start?: { localDate?: string; localTime?: string; dateTBA?: boolean; timeTBA?: boolean }; status?: { code?: string } };
  classifications?: { segment?: { name?: string }; genre?: { name?: string } }[];
  _embedded?: { venues?: { name?: string }[] };
}

// Not a show: parking, upgrades, gift cards, add-ons.
const NOT_A_SHOW = /\b(parking|upsell|upgrade|vip (?:package|experience)|gift cards?|add-?on|pre-?show|tailgate|suite|merch(?:andise)?|test event)\b/i;

// A wide picture, near phone size.
function pickImage(images: TicketmasterImage[] | undefined): string | undefined {
  const wide = (images ?? []).filter(image => image.ratio === '16_9' || image.ratio === '3_2');
  const pick = (wide.length ? wide : images ?? []).slice().sort((a, b) => Math.abs((a.width ?? 0) - 640) - Math.abs((b.width ?? 0) - 640))[0];
  return pick?.url?.startsWith('https://') ? pick.url : undefined;
}

function kindOf(event: TicketmasterEvent): string | undefined {
  const { segment, genre } = event.classifications?.[0] ?? {};
  const name = genre?.name && !/undefined|other|miscellaneous/i.test(genre.name) ? genre.name : segment?.name;
  return name && !/undefined|miscellaneous/i.test(name) ? name : undefined;
}

// One line per show however many nights it runs, in order. `moreDates`
// counts the other nights, not the other shows on the same night.
export function collapse(events: LocalEvent[]): LocalEvent[] {
  const sorted = events.slice().sort((a, b) => `${a.date} ${a.time ?? '99'}`.localeCompare(`${b.date} ${b.time ?? '99'}`));
  const shows = new Map<string, { show: LocalEvent; dates: Set<string> }>();
  for (const event of sorted) {
    const key = `${event.name.toLowerCase()}|${(event.venue ?? '').toLowerCase()}`;
    const seen = shows.get(key);
    if (seen) seen.dates.add(event.date);
    else shows.set(key, { show: { ...event }, dates: new Set([event.date]) });
  }
  return [...shows.values()].map(({ show, dates }) => (dates.size > 1 ? { ...show, moreDates: dates.size - 1 } : show));
}

// Ticketmaster's listings as the page shows them: real shows, in order.
export function fromTicketmaster(events: TicketmasterEvent[]): LocalEvent[] {
  const shows: LocalEvent[] = [];
  for (const event of events) {
    const start = event.dates?.start;
    if (!event.id || !event.name || !event.url || !start?.localDate || start.dateTBA) continue;
    if (event.dates?.status?.code === 'cancelled' || NOT_A_SHOW.test(event.name)) continue;
    if (!event.url.startsWith('https://')) continue;
    const venue = event._embedded?.venues?.[0]?.name;
    const time = !start.timeTBA && start.localTime ? start.localTime.slice(0, 5) : undefined;
    const image = pickImage(event.images);
    const kind = kindOf(event);
    shows.push({
      id: event.id,
      name: event.name.trim(),
      date: start.localDate,
      ...(time ? { time } : {}),
      ...(venue ? { venue } : {}),
      url: event.url,
      ...(image ? { image } : {}),
      ...(kind ? { kind } : {}),
      source: 'ticketmaster',
    });
  }
  return collapse(shows);
}

// --- SeatGeek ---
// Written from SeatGeek's API v2 as publicly documented; check it against a
// real answer once there's a client_id.

export interface SeatGeekEvent {
  id: number | string;
  title?: string;
  short_title?: string;
  url?: string;
  datetime_local?: string;
  date_tbd?: boolean;
  datetime_tbd?: boolean;
  time_tbd?: boolean;
  status?: string;
  type?: string;
  taxonomies?: { name?: string }[];
  venue?: { name?: string };
  performers?: { image?: string; genres?: { name?: string }[] }[];
}

// The kinds the page is for; games are the Sports page's.
const SEATGEEK_KINDS: Record<string, string> = {
  concert: 'Music',
  music_festival: 'Festival',
  comedy: 'Comedy',
  theater: 'Theatre',
  broadway_tickets_national: 'Theatre',
  classical: 'Classical',
  classical_opera: 'Opera',
  classical_orchestral_instrumental: 'Classical',
  dance_performance_tour: 'Dance',
  cirque_du_soleil: 'Circus',
  family: 'Family',
};
export const SEATGEEK_TAXONOMIES = ['concert', 'comedy', 'theater', 'classical', 'dance_performance_tour', 'family'];

export function fromSeatGeek(events: SeatGeekEvent[]): LocalEvent[] {
  const shows: LocalEvent[] = [];
  for (const event of events) {
    const name = (event.short_title || event.title || '').trim();
    const [date, clock] = (event.datetime_local ?? '').split('T');
    if (!event.id || !name || !event.url?.startsWith('https://') || !date || event.date_tbd || event.datetime_tbd) continue;
    if (/cancel|postpone/i.test(event.status ?? '') || NOT_A_SHOW.test(name)) continue;
    const kinds = [event.type, ...(event.taxonomies ?? []).map(taxonomy => taxonomy.name)].filter((kind): kind is string => !!kind);
    const known = kinds.find(kind => SEATGEEK_KINDS[kind]);
    if (!known) continue;
    const genre = event.performers?.[0]?.genres?.[0]?.name;
    const image = event.performers?.find(performer => performer.image?.startsWith('https://'))?.image;
    const time = !event.time_tbd && clock ? clock.slice(0, 5) : undefined;
    shows.push({
      id: `sg-${event.id}`,
      name,
      date,
      ...(time ? { time } : {}),
      ...(event.venue?.name ? { venue: event.venue.name } : {}),
      url: event.url,
      ...(image ? { image } : {}),
      kind: genre && known === 'concert' ? genre : SEATGEEK_KINDS[known],
      source: 'seatgeek',
    });
  }
  return collapse(shows);
}

// --- Clubs' own listings ---
// A club site that lists its shows for search engines (schema.org Event).

export interface Club {
  name: string;
  url: string;
  timeZone: string;
  kind: string;
}

// Billing words, not the act: "Special Event: Tommy Pope".
const BILLING = /^\s*(special event|helium presents|presents)\s*:\s*/i;
// Classes, not shows.
const NOT_A_GIG = /\b(academy|workshop|class(es)?|course|training)\b/i;

function localParts(when: Date, timeZone: string): { date: string; time: string } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(when)
      .map(part => [part.type, part.value])
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

function eventsIn(value: unknown): Record<string, any>[] {
  if (Array.isArray(value)) return value.flatMap(eventsIn);
  if (!value || typeof value !== 'object') return [];
  const node = value as Record<string, any>;
  const own = /Event$/.test(String(node['@type'] ?? '')) ? [node] : [];
  return [...own, ...eventsIn(node['@graph']), ...eventsIn(node.Events), ...eventsIn(node.events)];
}

// The club's shows in the next `days`, in its own time.
export function fromClubPage(html: string, club: Club, now: Date, days = 7): LocalEvent[] {
  const until = now.getTime() + days * 24 * 60 * 60 * 1000;
  const shows: LocalEvent[] = [];
  for (const [, json] of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: unknown;
    try {
      data = JSON.parse(json);
    } catch {
      continue;
    }
    for (const event of eventsIn(data)) {
      const name = String(event.name ?? '').replace(BILLING, '').replace(/\s+/g, ' ').trim();
      const url = String(event.url ?? '');
      const start = new Date(String(event.startDate ?? ''));
      if (!name || !url.startsWith('https://') || isNaN(start.getTime())) continue;
      if (start.getTime() < now.getTime() || start.getTime() > until || NOT_A_GIG.test(name)) continue;
      const { date, time } = localParts(start, club.timeZone);
      // "Ali Macofsky at The Fitler Club": the club's show, somewhere else.
      const elsewhere = name.match(/^(.+?)\s+at\s+(the\s+\S.*)$/i);
      const image = typeof event.image === 'string' && event.image.startsWith('https://') ? event.image : undefined;
      shows.push({ id: url, name: elsewhere?.[1] ?? name, date, time, venue: elsewhere?.[2] ?? club.name, url, ...(image ? { image } : {}), kind: club.kind, source: 'club' });
    }
  }
  return collapse(shows);
}

// "19:30" → "7:30 PM".
export function clockTime(time: string): string {
  const [hour, minute] = time.split(':').map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

// A local paper's own roundup of what's on.
const ROUNDUP =
  /\b(things to do|what to do|to-do list|weekend (?:guide|picks|events|plans)|this weekend|events? (?:this|happening)|concerts?|live music|shows? to see|festivals?|holiday (?:markets?|lights|events)|where to (?:eat|drink|go)|happy hours?|free things|best bets)\b/i;

export function isRoundup(title: string): boolean {
  return ROUNDUP.test(title);
}
