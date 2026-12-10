// Some bilingual outlets (KPBS, Nevada Independent, CalMatters) publish a
// Spanish copy of a story in the same feed, so it shows up twice. The app
// is English-only, so those copies are hidden. Counts Spanish function
// words, lowercase only: capitalized ones in an English headline are
// place names ("Los Feliz", "El Paso").
const SPANISH_WORDS = new Set([
  'el', 'la', 'los', 'las', 'del', 'de', 'que', 'por', 'para', 'una', 'un', 'con',
  'su', 'sus', 'como', 'en', 'y', 'se', 'al', 'es', 'mas', 'sobre', 'entre', 'tras',
]);
const MIN_DISTINCT = 3;
const MIN_SHARE = 0.2;

export function isLikelySpanish(text: string): boolean {
  const words = text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .match(/[A-Za-z]+/g);
  if (!words) return false;
  const hits = words.filter(word => SPANISH_WORDS.has(word));
  return new Set(hits).size >= MIN_DISTINCT && hits.length / words.length >= MIN_SHARE;
}
