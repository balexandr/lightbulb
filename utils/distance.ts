// How far a place is from the reader, worked out on the phone: the reader's
// location is never sent anywhere.

export interface Spot {
  lat: number;
  lng: number;
}

// Miles along the earth's surface.
export function milesBetween(a: Spot, b: Spot): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 3959 * 2 * Math.asin(Math.sqrt(h));
}

// "0.3 mi", "4.2 mi", "18 mi".
// Streets wind: a walk is about a quarter longer than the straight line,
// at 20 minutes a mile. Close enough to walk: the minutes; else the miles.
const WALK_MAX_MILES = 1.5;
export function walkOrMiles(miles: number): string {
  if (miles > WALK_MAX_MILES) return formatMiles(miles);
  return `${Math.max(1, Math.round(miles * 1.25 * 20))} min walk`;
}

export function formatMiles(miles: number): string {
  if (miles < 0.1) return '0.1 mi';
  return miles < 10 ? `${miles.toFixed(1)} mi` : `${Math.round(miles)} mi`;
}

// Nearest first; places with no location keep their order, after the rest.
export function byDistance<T extends Partial<Spot>>(items: T[], from: Spot): T[] {
  const far = (item: T) => (item.lat != null && item.lng != null ? milesBetween(from, { lat: item.lat, lng: item.lng }) : Infinity);
  return items
    .map((item, i) => ({ item, i, miles: far(item) }))
    .sort((a, b) => a.miles - b.miles || a.i - b.i)
    .map(entry => entry.item);
}
