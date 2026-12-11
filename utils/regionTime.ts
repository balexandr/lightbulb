import { CITY_REGIONS, Region } from '@/constants/newsConfig';

// Where each city's morning is. Cities only - a broad region like "the
// Midwest" has no local newsroom to alert from.
const ZONES: Partial<Record<Region, string>> = {
  philadelphia: 'America/New_York',
  'new-york': 'America/New_York',
  'washington-dc': 'America/New_York',
  detroit: 'America/Detroit',
  cleveland: 'America/New_York',
  indianapolis: 'America/Indiana/Indianapolis',
  columbus: 'America/New_York',
  miami: 'America/New_York',
  charlotte: 'America/New_York',
  chicago: 'America/Chicago',
  houston: 'America/Chicago',
  dallas: 'America/Chicago',
  austin: 'America/Chicago',
  'san-antonio': 'America/Chicago',
  minneapolis: 'America/Chicago',
  nashville: 'America/Chicago',
  'new-orleans': 'America/Chicago',
  milwaukee: 'America/Chicago',
  'kansas-city': 'America/Chicago',
  boston: 'America/New_York',
  atlanta: 'America/New_York',
  seattle: 'America/Los_Angeles',
  denver: 'America/Denver',
  pittsburgh: 'America/New_York',
  baltimore: 'America/New_York',
  cincinnati: 'America/New_York',
  tampa: 'America/New_York',
  orlando: 'America/New_York',
  buffalo: 'America/New_York',
  portland: 'America/Los_Angeles',
  sacramento: 'America/Los_Angeles',
  'st-louis': 'America/Chicago',
  'salt-lake-city': 'America/Denver',
  memphis: 'America/Chicago',
  'oklahoma-city': 'America/Chicago',
  jacksonville: 'America/New_York',
  raleigh: 'America/New_York',
  phoenix: 'America/Phoenix',
  'los-angeles': 'America/Los_Angeles',
  'bay-area': 'America/Los_Angeles',
  'san-diego': 'America/Los_Angeles',
  'las-vegas': 'America/Los_Angeles',
};

// Several hours, not one: the scheduler that wakes us can run late, and
// each city is only ever sent to once a day.
const MORNING_HOURS = [7, 8, 9];

export function localTime(region: Region, now: Date): { hour: number; date: string } | null {
  const timeZone = ZONES[region];
  if (!timeZone) return null;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
      .formatToParts(now)
      .map(p => [p.type, p.value])
  );
  return { hour: Number(parts.hour), date: `${parts.year}-${parts.month}-${parts.day}` };
}

// The day's edition turns over at 5am local, like a paper, not at midnight.
// Broad regions go by New York.
export function editionDate(region: Region, now: Date): string {
  const at = new Date(now.getTime() - 5 * 60 * 60 * 1000);
  return (localTime(region, at) ?? localTime('new-york', at))!.date;
}

export function citiesInTheMorning(now: Date): { region: Region; date: string }[] {
  return CITY_REGIONS.flatMap(region => {
    const local = localTime(region, now);
    return local && MORNING_HOURS.includes(local.hour) ? [{ region, date: local.date }] : [];
  });
}
