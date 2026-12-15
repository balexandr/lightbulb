import { clockTime, collapse, fromClubPage, fromSeatGeek, fromTicketmaster, isRoundup, LocalEvent, nextQuizzoDay, parseQuizzo, quizzoOn, TicketmasterEvent, whichWeeks } from './goingOut';

const SHEET = [
  ',Submit a location here!,,,,,,,,,,,',
  'Nov 2026,New/updated!,Time,Day,Neighborhood,Prize,Host,Address,Theme,Cost,Notes,,@',
  ',Yard\'s ,6:30 PM,Monday,Northern Liberties,,Kevin,Spring Garden St,,,,,',
  '468,Stogie Joe\'s,7:00 PM,Monday,Newbold,"$100 cash, $50 GC",,"1721 S Chadwick St, Philadelphia, PA 19145",x,,,,',
  '418,National Mechanics,8:00 PM,Wednesdday,Old City,,,22 S 3rd Street,x,,Reserve at 2157014883',
  ',Evil Genius,8:00 AM,Wednesday,Fishtown,,,,,,,,',
  '117,The International,7:00 PM,Wednesday (1st & 3rd),Fishtown,,mikev_ee,1624 N Front St,x,,First and third Wednesday',
  ',,,,,,,,,,,,',
  'Suburbs and New Jersey,,,,,,,,,,,,',
  '953,Neshaminy Brewing,6:00 PM,Wednesday (3rd),Croydon,,Lunch Money Quizzo,,x,,Third Thursday',
].join('\n');

describe('the quizzo sheet', () => {
  const nights = parseQuizzo(SHEET);

  it('reads each night, with quoted commas and misspelled days', () => {
    expect(nights.map(night => night.bar)).toEqual(["Yard's", "Stogie Joe's", 'National Mechanics', 'Evil Genius', 'The International', 'Neshaminy Brewing']);
    expect(nights[1]).toMatchObject({ day: 'Monday', time: '7:00 PM', prize: '$100 cash, $50 GC', neighborhood: 'Newbold' });
    expect(nights[2].day).toBe('Wednesday');
  });

  it('reads a morning time as the evening, and which weeks', () => {
    expect(nights[3].time).toBe('8:00 PM');
    expect(whichWeeks(nights[4])).toBe('1st & 3rd Wednesdays');
  });

  it("lists the city's nights first, each by time, then out of town", () => {
    expect(quizzoOn(nights, 'Wednesday').map(night => night.bar)).toEqual(['The International', 'Evil Genius', 'National Mechanics', 'Neshaminy Brewing']);
    expect(nights[5].suburbs).toBe(true);
  });

  it('finds the next night with any', () => {
    expect(nextQuizzoDay(nights, 'Friday')).toBe('Monday');
    expect(nextQuizzoDay(nights, 'Monday')).toBe('Monday');
  });
});

describe('Ticketmaster listings', () => {
  const event = (overrides: Partial<TicketmasterEvent> & { date?: string; time?: string; venue?: string }): TicketmasterEvent => ({
    id: overrides.id ?? Math.random().toString(),
    name: overrides.name ?? 'A Show',
    url: overrides.url ?? 'https://www.ticketmaster.com/event/1',
    dates: { start: { localDate: overrides.date ?? '2026-12-18', localTime: overrides.time ?? '19:30:00' }, ...(overrides.dates ?? {}) },
    _embedded: { venues: [{ name: overrides.venue ?? 'Xfinity Mobile Arena' }] },
    classifications: overrides.classifications ?? [{ segment: { name: 'Music' }, genre: { name: 'Rock' } }],
    images: overrides.images,
  });

  it('keeps real shows, in order, one line per show', () => {
    const shows = fromTicketmaster([
      event({ id: 'b', name: 'Wicked', date: '2026-12-19', venue: 'Academy of Music' }),
      event({ id: 'a', name: 'Big Band', date: '2026-12-18' }),
      event({ id: 'c', name: 'Wicked', date: '2026-12-20', venue: 'Academy of Music' }),
      event({ id: 'd', name: 'Big Band - Parking' }),
      event({ id: 'e', name: 'Gone', dates: { status: { code: 'cancelled' } } }),
      event({ id: 'f', name: 'No Link', url: 'http://insecure.example' }),
    ]);
    expect(shows.map(show => show.name)).toEqual(['Big Band', 'Wicked']);
    expect(shows[1]).toMatchObject({ venue: 'Academy of Music', moreDates: 1, time: '19:30', kind: 'Rock' });
  });

  it('picks a wide picture near phone size', () => {
    const [show] = fromTicketmaster([
      event({
        images: [
          { url: 'https://img/tall.jpg', ratio: '4_3', width: 640 },
          { url: 'https://img/huge.jpg', ratio: '16_9', width: 2048 },
          { url: 'https://img/right.jpg', ratio: '16_9', width: 640 },
        ],
      }),
    ]);
    expect(show.image).toBe('https://img/right.jpg');
  });

  it('says times the way people do', () => {
    expect(clockTime('19:30')).toBe('7:30 PM');
    expect(clockTime('00:05')).toBe('12:05 AM');
  });
});

it("spots the local papers' what's-on stories", () => {
  expect(isRoundup('Things to do in Philly this weekend')).toBe(true);
  expect(isRoundup('Holiday markets to visit in December')).toBe(true);
  expect(isRoundup('City Council passes budget')).toBe(false);
});

describe('one line per show', () => {
  const show = (date: string, time: string): LocalEvent => ({ id: `${date}${time}`, name: 'Tommy Pope', venue: 'Helium', date, time, url: 'https://x' });

  it('counts other nights, not other shows the same night', () => {
    const [only] = collapse([show('2026-12-19', '21:15'), show('2026-12-18', '21:15'), show('2026-12-18', '19:00'), show('2026-12-20', '19:00')]);
    expect(only).toMatchObject({ date: '2026-12-18', time: '19:00', moreDates: 2 });
    expect(collapse([show('2026-12-18', '19:00'), show('2026-12-18', '21:15')])[0].moreDates).toBeUndefined();
  });
});

describe("a club's own listings", () => {
  const club = { name: 'Helium Comedy Club', url: 'https://philadelphia.heliumcomedy.com/', timeZone: 'America/New_York', kind: 'Comedy' };
  const page = (events: object[]) =>
    `<html><script type="application/ld+json">${JSON.stringify({ '@type': 'Place', name: 'Helium', Events: events })}</script></html>`;
  const event = (name: string, startDate: string, url = `https://philadelphia.heliumcomedy.com/shows/${name.length}${startDate}`) => ({
    '@type': 'Event',
    name,
    startDate,
    url,
    image: 'https://files.seatengine.com/a.jpg',
  });
  const now = new Date('2026-12-14T20:00:00Z');

  it("reads shows in the club's own time, without the billing", () => {
    const [show] = fromClubPage(page([event('Special Event: Tommy Pope', '2026-12-18T00:30:00Z')]), club, now);
    expect(show).toMatchObject({ name: 'Tommy Pope', date: '2026-12-17', time: '19:30', venue: 'Helium Comedy Club', kind: 'Comedy', source: 'club' });
    expect(show.image).toBe('https://files.seatengine.com/a.jpg');
  });

  it('leaves out classes, past shows, far-off shows and insecure links', () => {
    const shows = fromClubPage(
      page([
        event('Helium Comedy Academy: Stand-Up Workshop', '2026-12-16T15:00:00Z'),
        event('Gone', '2026-12-14T19:00:00Z'),
        event('Far', '2027-01-30T01:00:00Z'),
        event('Plain', '2026-12-16T01:00:00Z', 'http://philadelphia.heliumcomedy.com/shows/1'),
        event('Real', '2026-12-16T01:00:00Z'),
      ]),
      club,
      now
    );
    expect(shows.map(show => show.name)).toEqual(['Real']);
  });

  it('puts a show held elsewhere at its own venue', () => {
    const [show] = fromClubPage(page([event('Helium Presents: Ali Macofsky at The Fitler Club', '2026-12-19T00:00:00Z')]), club, now);
    expect(show).toMatchObject({ name: 'Ali Macofsky', venue: 'The Fitler Club' });
  });

  it('shrugs off a page with no listings or broken ones', () => {
    expect(fromClubPage('<html></html>', club, now)).toEqual([]);
    expect(fromClubPage('<script type="application/ld+json">{oops</script>', club, now)).toEqual([]);
  });
});

describe('SeatGeek listings', () => {
  const event = (overrides: object) => ({
    id: 1,
    title: 'Big Band Live',
    url: 'https://seatgeek.com/big-band-tickets/1',
    datetime_local: '2026-12-18T19:30:00',
    type: 'concert',
    venue: { name: 'The Met Philadelphia' },
    performers: [{ image: 'https://seatgeek.com/images/a.jpg', genres: [{ name: 'Jazz' }] }],
    ...overrides,
  });

  it('keeps shows, with their genre, and leaves out games', () => {
    const shows = fromSeatGeek([
      event({}),
      event({ id: 2, title: 'Eagles at Giants', type: 'nfl' }),
      event({ id: 3, title: 'Jim Gaffigan', type: 'comedy', performers: [] }),
      event({ id: 4, title: 'Later', time_tbd: true, datetime_local: '2026-12-19T03:30:00' }),
      event({ id: 5, title: 'Unsure', date_tbd: true }),
    ]);
    expect(shows.map(show => show.name)).toEqual(['Big Band Live', 'Jim Gaffigan', 'Later']);
    expect(shows[0]).toMatchObject({ id: 'sg-1', time: '19:30', venue: 'The Met Philadelphia', kind: 'Jazz', source: 'seatgeek', image: 'https://seatgeek.com/images/a.jpg' });
    expect(shows[1].kind).toBe('Comedy');
    expect(shows[2].time).toBeUndefined();
  });
});
