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

const simple = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// Built once per city: the list is searched on every keystroke.
const built = new Map<string, (Neighborhood & { simple: string; words: string[] })[]>();
function listFor(region: Region | 'unspecified') {
  let list = built.get(region);
  if (!list) {
    list = (ALL[region] ?? []).map(([name, lat, lng]) => ({ name, lat, lng, simple: simple(name), words: simple(name).split(/[\s-]+/) }));
    built.set(region, list);
  }
  return list;
}

const plain = ({ name, lat, lng }: Neighborhood): Neighborhood => ({ name, lat, lng });

export function neighborhoodsIn(region: Region | 'unspecified'): Neighborhood[] {
  return listFor(region).map(plain);
}

// As the reader types: names starting with it first, then any word in the name.
export function suggestNeighborhoods(region: Region | 'unspecified', typed: string): Neighborhood[] {
  const want = simple(typed);
  if (!want) return [];
  const all = listFor(region);
  const starts = all.filter(place => place.simple.startsWith(want));
  const words = all.filter(place => !place.simple.startsWith(want) && place.words.some(word => word.startsWith(want)));
  return [...starts, ...words].slice(0, SUGGESTIONS).map(plain);
}

// The one the reader typed, spelled as the list has it.
export function findNeighborhood(region: Region | 'unspecified', typed: string): Neighborhood | undefined {
  const want = simple(typed);
  const found = listFor(region).find(place => place.simple === want);
  return found && plain(found);
}

// The neighborhoods around a spot, nearest first, its own (if it's one) first of all.
export function nextDoor(region: Region | 'unspecified', home: Neighborhood): Neighborhood[] {
  return listFor(region)
    .filter(place => place.name !== home.name)
    .map(place => ({ place: plain(place), miles: milesBetween(home, place) }))
    .filter(({ miles }) => miles <= NEXT_DOOR_MILES)
    .sort((a, b) => a.miles - b.miles)
    .map(({ place }) => place);
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Whether the text names the place: as a proper noun ("Fishtown", not "poplar").
const patterns = new Map<string, RegExp>();
export function names(text: string | undefined, place: string): boolean {
  if (!text) return false;
  let pattern = patterns.get(place);
  if (!pattern) {
    pattern = new RegExp(`(^|[^\\p{L}])${escape(place)}(?![\\p{L}])`, 'u');
    patterns.set(place, pattern);
  }
  return pattern.test(text);
}
