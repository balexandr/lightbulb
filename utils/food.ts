// The Food & Drink page: the MICHELIN Guide's picks in the reader's city,
// and the local food press sorted into what's opened, what's coming, what's
// closing, and its guides. Shared by the server route and the app.

import { NewsItem } from '@/types/news';

export type MichelinAward = '3 Stars' | '2 Stars' | '1 Star' | 'Bib Gourmand';

// Facts from the Guide (never its write-ups): see scripts/michelin-picks.mjs.
export interface MichelinPick {
  name: string;
  award: MichelinAward;
  cuisine?: string;
  price?: string;
  address: string;
  website?: string;
  // The restaurant's page in the Guide.
  guide: string;
  // Its own booking page (Resy, OpenTable, Tock, SevenRooms), as its site links it.
  book?: string;
  lat?: number;
  lng?: number;
}

export type FoodKind = 'opened' | 'opening' | 'closing' | 'guide' | 'news';

export interface FoodStory {
  title: string;
  url: string;
  outlet: string;
  image?: string;
  publishedAt: string;
  kind: FoodKind;
}

export interface FoodAndDrink {
  picks: MichelinPick[];
  stories: FoodStory[];
}

// A food story as the reader opens it.
export const foodStoryItem = (story: FoodStory): NewsItem => ({
  id: story.url,
  title: story.title,
  url: story.url,
  source: { name: story.outlet, type: 'rss' },
  publishedAt: new Date(story.publishedAt),
  ...(story.image ? { imageUrl: story.image } : {}),
});

const CLOSING = /\b(clos(?:e|es|ed|ing|ure|ures)|shutter(?:s|ed|ing)?|shuts?(?: down)?|last (?:day|call|service|night)|final (?:day|service|weekend|night)|farewell|goodbye to)\b/i;
const OPENING = /\b(coming (?:to|soon)|to open|will open|plans? to open|is opening|opening (?:soon|in|this|next|on|date)|set to (?:open|debut)|on the way|headed to|takes over)\b/i;
const OPENED =
  /\b(now open|opens|opened|debuts?|debuted|has arrived|arrives|lands in|soft[- ]open(?:s|ed|ing)?|grand opening|just opened|newly opened|newcomer|newest (?:restaurant|bar|spot|cafe)|restaurant openings|new (?:restaurant|bar|bistro|spot|cafe|café|bakery|taqueria|pizzeria|steakhouse|wine bar|cocktail bar|sports bar|izakaya|diner|brewery|location)|new [\w'’-]+(?: [\w'’-]+)? (?:restaurant|bar|spot|bistro|cafe))\b/i;
// A list is a guide, even of new places.
const LIST = /\b(best|essential|mapped|where to|must[- ]try|\d+ (?:great|top|new|classic|favorite|best))\b/i;
const GUIDE = /\b(best|essential|where to|guide|hottest|heatmap|mapped|must[- ]try|spots|places to|\d+ (?:great|top|new|classic|favorite)|bottomless|brunches|happy hours?)\b/i;

// What a headline is about. Closings first: "Closes to reopen" is a closing.
export function kindOf(title: string): FoodKind {
  if (CLOSING.test(title) && !/\bclose(?:ly| to| call)\b/i.test(title)) return 'closing';
  if (OPENING.test(title)) return 'opening';
  if (LIST.test(title)) return 'guide';
  if (OPENED.test(title)) return 'opened';
  if (GUIDE.test(title)) return 'guide';
  return 'news';
}

// "★★", "★", or "Bib Gourmand", as the Guide marks them.
export function awardLabel(award: MichelinAward): string {
  if (award === 'Bib Gourmand') return 'Bib Gourmand';
  return '★'.repeat(Number(award[0]));
}

// Where to book: the restaurant's own page if its site links one, else a
// search on OpenTable for it by name and city. A counter-service place
// ($, no booking page) takes no bookings: none.
export function bookingFor(pick: MichelinPick, city: string): { label: string; url: string } | null {
  if (pick.book) {
    const host = new URL(pick.book).hostname.replace(/^www\./, '');
    const label = host.startsWith('resy') ? 'Resy' : host.startsWith('opentable') ? 'OpenTable' : host.startsWith('exploretock') ? 'Tock' : 'SevenRooms';
    return { label: `Book on ${label}`, url: pick.book };
  }
  if (pick.price === '$') return null;
  return { label: 'Find on OpenTable', url: `https://www.opentable.com/s?term=${encodeURIComponent(`${pick.name} ${city}`)}` };
}

// Directions in Apple Maps, by name and address.
export function directionsTo(pick: MichelinPick): string {
  return `https://maps.apple.com/?q=${encodeURIComponent(pick.name)}&address=${encodeURIComponent(pick.address)}`;
}
