// What a MICHELIN pick is like, as short tags: from the Guide's facilities
// list, and the feel of the room from words in its description (the
// description itself is never kept). Used by scripts/michelin-picks.mjs.
//
//   node scripts/michelin-features.mjs michelin_my_maps.csv
//
// run directly, adds the tags to constants/michelin.json without the
// slower booking-link pass.

const FACILITIES = {
  Terrace: 'patio',
  'Counter dining': 'counter',
  Brunch: 'brunch',
  'Bring your own bottle': 'byob',
  'Credit cards not accepted': 'cash',
  'Interesting wine list': 'wine',
};

// A feel word counts only when it's about the place, not the food:
// "cozy little spot", "lively dining room", "buzzy atmosphere".
const PLACE = '(?:room|space|spot|setting|interior|atmosphere|vibe|ambiance|ambience|decor|place|bar|crowd|scene|restaurant|dining|tavern|bistro|neighborhood joint|joint)';
const near = words => new RegExp(`\\b(?:${words})\\b(?:\\W+[\\w'-]+){0,2}?\\W+${PLACE}`, 'i');
const FEEL = [
  ['lively', near('lively|buzzy|buzzing|bustling|boisterous|loud|energetic|raucous')],
  ['cozy', near('cozy|cosy|snug')],
  ['intimate', near('intimate|hushed|quiet|serene|tranquil')],
  ['elegant', near('elegant|formal|refined|luxurious|swanky|polished')],
  ['casual', near('casual|laid-back|relaxed|unpretentious|no-frills|easygoing')],
];

export function featuresOf(row) {
  const out = [];
  const description = row.Description ?? '';
  // At most one feel: two would often disagree.
  const feel = FEEL.find(([, pattern]) => pattern.test(description));
  if (feel) out.push(feel[0]);
  if (/\btasting menu\b/i.test(description)) out.push('tasting');
  for (const facility of (row.FacilitiesAndServices ?? '').split(',')) {
    const feature = FACILITIES[facility.trim()];
    if (feature && !out.includes(feature)) out.push(feature);
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { readFileSync, writeFileSync } = await import('node:fs');
  const { parseCsv } = await import('./michelin-csv.mjs');
  const rows = parseCsv(readFileSync(process.argv[2], 'utf8'));
  const byGuide = new Map(rows.map(row => [row.Url, row]));
  const file = new URL('../constants/michelin.json', import.meta.url);
  const picks = JSON.parse(readFileSync(file, 'utf8'));
  const counts = {};
  for (const list of Object.values(picks))
    for (const pick of list) {
      const row = byGuide.get(pick.guide);
      delete pick.features;
      const features = row ? featuresOf(row) : [];
      if (features.length) pick.features = features;
      features.forEach(feature => (counts[feature] = (counts[feature] ?? 0) + 1));
    }
  writeFileSync(file, `${JSON.stringify(picks, null, 1)}\n`);
  console.log(counts);
}
