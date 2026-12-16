#!/usr/bin/env node
// Builds constants/neighborhoods.json: each city's neighborhoods ("Fishtown")
// and where they are, from OpenStreetMap (ODbL), so the reader can pick
// theirs without a lookup, and stories that name it can be found.
//
//   node scripts/neighborhoods.mjs
//
// Neighborhoods rarely change; run it when a city is added.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';

// The public servers take turns, and are busy at times.
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
// The city and its near suburbs, not the whole metro's circle.
const MAX_MILES = 12;

const centers = [...readFileSync(new URL('../constants/cityCenters.ts', import.meta.url), 'utf8').matchAll(/^\s+'?([a-z-]+)'?: \{ lat: ([-\d.]+), lng: ([-\d.]+), miles: (\d+) \}/gm)].map(
  ([, region, lat, lng, miles]) => ({ region, lat: Number(lat), lng: Number(lng), miles: Math.min(Number(miles), MAX_MILES) })
);

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function placesNear({ lat, lng, miles }) {
  const query = `[out:json][timeout:90];node["place"~"^(neighbourhood|suburb|quarter)$"]["name"](around:${Math.round(miles * 1609)},${lat},${lng});out;`;
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      const response = await fetch(OVERPASS[attempt % OVERPASS.length], { method: 'POST', body: new URLSearchParams({ data: query }), headers: { 'User-Agent': 'lightbulb-neighborhoods-script' } });
      const text = await response.text();
      if (response.ok && text.startsWith('{')) return JSON.parse(text).elements;
    } catch {
      // A dropped connection: try again, like a busy server.
    }
    // Busy: the public server asks for patience.
    await wait(15000 * attempt);
  }
  throw new Error('Overpass kept refusing');
}

const FILE = new URL('../constants/neighborhoods.json', import.meta.url);
// [name, lat, lng], to keep the app small.
const save = out => writeFileSync(FILE, `${JSON.stringify(out).replace(/\],\[/g, '],\n[').replace(/\]\],"/g, ']],\n"')}\n`);

// Saved as it goes: a run cut short picks up where it stopped. --all starts over.
const out = existsSync(FILE) && !process.argv.includes('--all') ? JSON.parse(readFileSync(FILE, 'utf8')) : {};
for (const center of centers) {
  if (out[center.region]) continue;
  const seen = new Set();
  out[center.region] = (await placesNear(center))
    .map(place => [place.tags.name.trim(), Math.round(place.lat * 1e4) / 1e4, Math.round(place.lon * 1e4) / 1e4])
    .filter(([name]) => name && !seen.has(name.toLowerCase()) && seen.add(name.toLowerCase()))
    .sort((a, b) => a[0].localeCompare(b[0]));
  console.log(center.region, out[center.region].length);
  save(out);
  await wait(3000);
}
