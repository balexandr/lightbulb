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

// Same idea for days: an article says "Friday" and the model writes
// "Friday, December 13" when Friday is the 11th.
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTH = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
const DAY = '(?:[12]\\d|3[01]|0?[1-9])(?:st|nd|rd|th)?(?!\\d)';
// Month first or day first, and the second half of a range ("Dec. 10-12").
const MONTH_DAY = new RegExp(`\\b${MONTH}\\.?\\s+(${DAY})(?:\\s*(?:-|–|to|and|through)\\s*(${DAY})(?!\\s*(?:%|percent|[a-z]{4,})))?`, 'g');
const DAY_MONTH = new RegExp(`\\b(${DAY})\\s+${MONTH}\\b`, 'g');
const NUMERIC = /\b(1[0-2]|0?[1-9])\/(3[01]|[12]\d|0?[1-9])\b/g;

function monthOf(match: string): number {
  return MONTHS.findIndex(m => match.toLowerCase().replace(/^[^a-z]*(?:st|nd|rd|th)?\s*/, '').startsWith(m));
}

// Every "month-day" in the text, with how it was written.
function findDates(text: string): { key: string; written: string }[] {
  const dates: { key: string; written: string }[] = [];
  for (const m of text.matchAll(MONTH_DAY)) {
    for (const day of [m[1], m[2]]) if (day) dates.push({ key: `${monthOf(m[0])}-${parseInt(day, 10)}`, written: m[0] });
  }
  for (const m of text.matchAll(DAY_MONTH)) dates.push({ key: `${monthOf(m[0])}-${parseInt(m[1], 10)}`, written: m[0] });
  for (const m of text.matchAll(NUMERIC)) dates.push({ key: `${Number(m[1]) - 1}-${Number(m[2])}`, written: m[0] });
  return dates;
}

// Dates in `text` that the source doesn't give. One worked out correctly
// is fine: today, yesterday, or tomorrow, or a day this coming or past
// week that the source names ("Friday").
export function findInventedDates(text: string, sourceText: string, now: Date = new Date()): string[] {
  const known = new Set(findDates(sourceText).map(d => d.key));
  const source = sourceText.toLowerCase();
  for (let offset = -7; offset <= 7; offset++) {
    const day = new Date(now.getTime() + offset * 24 * 60 * 60 * 1000);
    if (Math.abs(offset) <= 1 || source.includes(WEEKDAYS[day.getUTCDay()])) known.add(`${day.getUTCMonth()}-${day.getUTCDate()}`);
  }
  return [...new Set(findDates(text).filter(d => !known.has(d.key)).map(d => d.written))];
}

// Last resort: "Friday, December 13" becomes "Friday"; any other sentence
// with an invented date goes, unless it's the only one.
export function stripDates(text: string, dates: string[], sourceText: string, now: Date = new Date()): string {
  const trimmed = dates.reduce(
    (t, date) => t.replace(new RegExp(`\\b(${WEEKDAYS.join('|')}),?\\s+${date.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'gi'), '$1'),
    text
  );
  const kept = trimmed.split(/(?<=[.!?])\s+/).filter(s => findInventedDates(s, sourceText, now).length === 0);
  return kept.length > 0 ? kept.join(' ') : trimmed;
}
