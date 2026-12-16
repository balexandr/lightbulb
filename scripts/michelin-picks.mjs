#!/usr/bin/env node
// Builds constants/michelin.json: each city's MICHELIN Guide stars and Bib
// Gourmands, as plain facts (name, award, cuisine, price, address, links),
// never the Guide's own write-ups. From the public michelin-my-maps
// dataset; each restaurant's own site is read once for a booking link
// (Resy, OpenTable, Tock, SevenRooms) when it has one.
//
//   node scripts/michelin-picks.mjs
//
// The Guide changes once a year; run it after a new edition.

import { readFileSync, writeFileSync } from 'node:fs';

const DATASET = 'https://raw.githubusercontent.com/ngshiheng/michelin-my-maps/main/data/michelin_my_maps.csv';
const AWARDS = ['3 Stars', '2 Stars', '1 Star', 'Bib Gourmand'];
const BOOKING =
  /https?:\/\/(?:www\.)?(?:resy\.com\/cities\/[^"'\s<>?#]+\/venues\/[^"'\s<>?#]+|opentable\.com\/(?:r\/[^"'\s<>?#]+|restaurant\/profile\/\d+)|exploretock\.com\/[a-z0-9-]+|(?:www\.)?sevenrooms\.com\/(?:reservations|explore)\/[^"'\s<>?#]+)/i;
const BROWSER = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';

// constants/cityCenters.ts, read as text: `region: { lat, lng, miles }`.
const centers = [...readFileSync(new URL('../constants/cityCenters.ts', import.meta.url), 'utf8').matchAll(/^\s+'?([a-z-]+)'?: \{ lat: ([-\d.]+), lng: ([-\d.]+), miles: (\d+) \}/gm)].map(
  ([, region, lat, lng, miles]) => ({ region, lat: Number(lat), lng: Number(lng), miles: Number(miles) })
);

function parseCsv(text) {
  const rows = [];
  let row = [];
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
  const [heading, ...body] = rows;
  return body.filter(cells => cells.length === heading.length).map(cells => Object.fromEntries(heading.map((name, i) => [name, cells[i]])));
}

const miles = (a, b) => {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 3959 * 2 * Math.asin(Math.sqrt(h));
};

// A sister restaurant's link, or a booking widget's own script, isn't this
// restaurant's page: its address must carry a word of the name.
const PLAIN = new Set(['the', 'and', 'bar', 'restaurant', 'kitchen', 'cafe', 'house', 'grill', 'room', 'club', 'tock', 'resy']);
const letters = text => text.normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase();
function isItsOwn(link, name) {
  const path = letters(new URL(link).pathname);
  return name
    .normalize('NFD')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(word => word.length >= 3 && !PLAIN.has(word))
    .some(word => path.includes(letters(word)));
}

async function bookingLink(site, name) {
  if (!site?.startsWith('http')) return undefined;
  try {
    const response = await fetch(site, { headers: { 'User-Agent': BROWSER }, redirect: 'follow', signal: AbortSignal.timeout(12000) });
    if (!response.ok) return undefined;
    const html = (await response.text()).slice(0, 1_000_000);
    const link = [...html.matchAll(new RegExp(BOOKING.source, 'gi'))].map(([found]) => found.replace(/^http:/, 'https:')).find(found => isItsOwn(found, name));
    return link;
  } catch {
    return undefined;
  }
}

async function inBatches(items, size, work) {
  const out = [];
  for (let i = 0; i < items.length; i += size) out.push(...(await Promise.all(items.slice(i, i + size).map(work))));
  return out;
}

const response = await fetch(DATASET);
if (!response.ok) throw new Error(`Dataset answered ${response.status}`);
const picks = parseCsv(await response.text()).filter(row => /USA$/.test(row.Location) && AWARDS.includes(row.Award));
console.log(`${picks.length} US stars and Bib Gourmands`);

const byRegion = {};
const wanted = [];
for (const row of picks) {
  const at = { lat: Number(row.Latitude), lng: Number(row.Longitude) };
  const regions = centers.filter(center => miles(center, at) <= center.miles).map(center => center.region);
  if (!regions.length) continue;
  const pick = {
    name: row.Name.trim(),
    award: row.Award,
    ...(row.Cuisine ? { cuisine: row.Cuisine.split(',')[0].trim() } : {}),
    ...(row.Price ? { price: row.Price.replace(/[^$]/g, '') } : {}),
    address: row.Address.replace(/, USA$/, '').replace(/, \d{5}(-\d{4})?$/, ''),
    ...(row.WebsiteUrl?.startsWith('http') ? { website: row.WebsiteUrl } : {}),
    guide: row.Url,
    // For "nearest first", worked out on the phone.
    lat: Math.round(at.lat * 1e5) / 1e5,
    lng: Math.round(at.lng * 1e5) / 1e5,
  };
  wanted.push(pick);
  for (const region of regions) (byRegion[region] ??= []).push(pick);
}

const links = await inBatches(wanted, 12, pick => bookingLink(pick.website, pick.name));
wanted.forEach((pick, i) => links[i] && (pick.book = links[i]));
console.log(`${links.filter(Boolean).length} of ${wanted.length} sites link a booking page`);

const order = award => AWARDS.indexOf(award);
for (const region of Object.keys(byRegion)) byRegion[region].sort((a, b) => order(a.award) - order(b.award) || a.name.localeCompare(b.name));
const sorted = Object.fromEntries(Object.keys(byRegion).sort().map(region => [region, byRegion[region]]));
writeFileSync(new URL('../constants/michelin.json', import.meta.url), `${JSON.stringify(sorted, null, 1)}\n`);
// Which cities have any, for the app (the list itself stays on the server).
writeFileSync(
  new URL('../constants/michelinCities.ts', import.meta.url),
  `import { Region } from '@/constants/newsConfig';\n\n// Written by scripts/michelin-picks.mjs: the cities with MICHELIN Guide picks.\nexport const MICHELIN_CITIES: Region[] = ${JSON.stringify(Object.keys(sorted)).replace(/"/g, "'").replace(/,/g, ', ')};\n`
);
console.log(Object.entries(sorted).map(([region, list]) => `${region} ${list.length}`).join(', '));
