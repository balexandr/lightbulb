// Articles often say "last November" or "July 1" with no year, and the
// model sometimes fills in a wrong one. The prompt forbids it; this is the
// code check behind it. A year in a summary is fine if the source text
// has it, or if it's this year or next (which today's date, also in the
// prompt, makes safe to infer).
const YEAR = /\b(?:19|20)\d{2}\b/g;

export function findInventedYears(summary: string, sourceText: string, now: Date = new Date()): string[] {
  const current = now.getUTCFullYear();
  const known = new Set([...(sourceText.match(YEAR) ?? []), String(current), String(current + 1)]);
  return [...new Set(summary.match(YEAR) ?? [])].filter(year => !known.has(year));
}

// Last resort when a rewrite still has one: cut the year, and the
// preposition that only leads into it ("in 2024"), keeping the sentence.
export function stripYears(summary: string, years: string[]): string {
  return years
    .reduce(
      (text, year) =>
        text
          .replace(new RegExp(`,?\\s+(?:late |early |mid-)?(?:in|since|during|by|from|of)\\s+(?:late |early |mid-)?${year}\\b`, 'gi'), '')
          .replace(new RegExp(`,?\\s*\\b${year}\\b`, 'g'), ''),
      summary
    )
    .replace(/\s{2,}/g, ' ')
    .trim();
}
