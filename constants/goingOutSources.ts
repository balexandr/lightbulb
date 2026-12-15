import { Region } from '@/constants/newsConfig';
import { Club } from '@/utils/goingOut';

// Places that list their own shows on their sites in a form a program can
// read (schema.org Event), each checked live on 2026-12-14. robots.txt
// allows it; each show links back to the club's own page for tickets.
const helium = (city: string, timeZone: string, where = ''): Club => ({
  name: `Helium Comedy Club${where}`,
  url: `https://${city}.heliumcomedy.com/`,
  timeZone,
  kind: 'Comedy',
});

export const CLUBS: Partial<Record<Region, Club[]>> = {
  philadelphia: [helium('philadelphia', 'America/New_York')],
  portland: [helium('portland', 'America/Los_Angeles')],
  'st-louis': [helium('st-louis', 'America/Chicago')],
  buffalo: [helium('buffalo', 'America/New_York')],
  indianapolis: [helium('indianapolis', 'America/Indiana/Indianapolis')],
  atlanta: [helium('atlanta', 'America/New_York', ', Alpharetta')],
};

// Local papers' own events sections, as RSS: headlines and links only.
export interface EventFeed {
  outlet: string;
  url: string;
}

export const EVENT_FEEDS: Partial<Record<Region, EventFeed[]>> = {
  philadelphia: [{ outlet: 'PhillyVoice', url: 'https://www.phillyvoice.com/feed/section/events/' }],
};
