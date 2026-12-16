import { Region } from '@/constants/newsConfig';
import NEIGHBORHOODS from '@/constants/neighborhoods.json';
import { milesBetween, Spot } from '@/utils/distance';

// A city's neighborhoods, from OpenStreetMap (scripts/neighborhoods.mjs):
// for picking one's own without a lookup, and finding stories that name it.

export interface Neighborhood extends Spot {
  name: string;
}

// Next door: close enough that its news is the reader's news too.
const NEXT_DOOR_MILES = 1;
const SUGGESTIONS = 6;

const ALL = NEIGHBORHOODS as unknown as Record<string, [string, number, number][]>;

export function neighborhoodsIn(region: Region | 'unspecified'): Neighborhood[] {
  return (ALL[region] ?? []).map(([name, lat, lng]) => ({ name, lat, lng }));
}

const simple = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// As the reader types: names starting with it first, then any word in the name.
export function suggestNeighborhoods(region: Region | 'unspecified', typed: string): Neighborhood[] {
  const want = simple(typed);
  if (!want) return [];
  const all = neighborhoodsIn(region);
  const starts = all.filter(place => simple(place.name).startsWith(want));
  const words = all.filter(place => !starts.includes(place) && simple(place.name).split(/[\s-]+/).some(word => word.startsWith(want)));
  return [...starts, ...words].slice(0, SUGGESTIONS);
}

// The one the reader typed, spelled as the list has it.
export function findNeighborhood(region: Region | 'unspecified', typed: string): Neighborhood | undefined {
  const want = simple(typed);
  return neighborhoodsIn(region).find(place => simple(place.name) === want);
}

// The neighborhoods around a spot, nearest first, its own (if it's one) first of all.
export function nextDoor(region: Region | 'unspecified', home: Neighborhood): Neighborhood[] {
  return neighborhoodsIn(region)
    .filter(place => place.name !== home.name && milesBetween(home, place) <= NEXT_DOOR_MILES)
    .sort((a, b) => milesBetween(home, a) - milesBetween(home, b));
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Whether the text names the place: as a proper noun ("Fishtown", not "poplar").
export function names(text: string | undefined, place: string): boolean {
  return !!text && new RegExp(`(^|[^\\p{L}])${escape(place)}(?![\\p{L}])`, 'u').test(text);
}
