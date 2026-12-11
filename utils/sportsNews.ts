import { NewsItem } from '@/types/news';

export type SportsTag = 'Injury' | 'Trade' | 'Draft' | 'Roster move' | 'Coaching';

// Not news about the team: betting ads, game-night chat, filler.
const FILLER =
  /\b(promo codes?|bonus bets?|sportsbook|betting|odds|parlays?|prop bets?|best bets|fantasy|game ?threads?|discussion threads?|open threads?|trivia|birthday|podcast|puckcast|mailbag|photo gallery|wallpapers?|giveaway|sweepstakes|debut seasons|in each farm system|practice squad updates|minor \w+ transactions|transcript|live chat|rule 5 draft results|updated \d+ nfl draft order|players? of the week|transactions history|live (?:updates|coverage|discussion|blog)|discussion:|game discussion|discussion$|public skate|fan chat|daily links|open mic|rooting guide|crossword|how to watch|where to watch|game picks)\b/i;

// Talk about what might happen, or did long ago. Shown, never tagged.
const SPECULATION =
  /\?|\b(mock|(?:should|could|would)(?:n[’']t)?|might|likely|estimated|rumou?rs?|targets?|candidates?|ideas?|suggested|predictions?|rankings?|ranked|grades?|report card|tracker|big board|prospects?|history|anniversary|all-time|former|preview|podcast)\b/i;

// The first match wins, so the most telling ones come first.
const TAGS: [SportsTag, RegExp][] = [
  ['Injury', /\binjur(?:y|ies|ed)\b|\b(?:ruled|remains?|listed) out\b|\bout (?:for|vs\.?|against|indefinitely|\d)|\bsidelined\b|\bconcussion\b|\bsurgery\b|\bACL\b|\bhamstring\b|\bday-to-day\b|\bon (?:the )?(?:IR|IL)\b|\bmiss(?:es|ing)? (?:the )?(?:game|season|rest|\w+ weeks?)\b/i],
  ['Trade', /\btrad(?:e|es|ed)\b|\bacquires?d?\b/i],
  ['Coaching', /\b(?:fires?|fired|hires?|hired|names?|named|part ways)\b.*\b(?:coach|manager|coordinator|GM|general manager)\b/i],
  ['Draft', /\bdraft(?:s|ed)?\b|\bselects?\b|\bround pick\b/i],
  ['Roster move', /\b(?:re-?)?sign(?:s|ed|ing)?\b(?! of)|\bextension\b|\bwaive[sd]?\b|\bwaivers\b|\bpromoted?\b|\belevated?\b|\bactivate[sd]?\b|\bcall(?:s|ed)? up\b|\brecall(?:s|ed)?\b|\boption(?:s|ed)\b|\breleased?\b|\broster (?:moves?|news|decisions)\b|\bfree agen(?:t|cy)\b/i],
];

export function isSportsFiller(title: string): boolean {
  return FILLER.test(title);
}

// From the headline alone: simple word matching, so sometimes wrong.
export function sportsTag(title: string): SportsTag | null {
  if (SPECULATION.test(title)) return null;
  return TAGS.find(([, pattern]) => pattern.test(title))?.[0] ?? null;
}

const BIG_NEWS_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;
const BIG_NEWS_COUNT = 5;
const BIG_NEWS_PER_TEAM = 2;
const TEAM_COUNT = 6;

export interface SportsSection {
  label: string;
  items: NewsItem[];
}

// The sports page, top to bottom: the big news, then each team, whichever
// has the newest story first. Expects newest first.
export function arrangeSports(items: NewsItem[], related: Map<string, NewsItem[]>, now: number = Date.now()): SportsSection[] {
  const big: NewsItem[] = [];
  const covered = new Set<string>();
  const perTeam = new Map<string, number>();
  for (const item of items) {
    const team = item.team ?? '';
    const used = perTeam.get(team) ?? 0;
    if (big.length >= BIG_NEWS_COUNT || used >= BIG_NEWS_PER_TEAM) continue;
    if (!sportsTag(item.title) || now - item.publishedAt.getTime() > BIG_NEWS_MAX_AGE_MS) continue;
    // Another outlet's version of one already up there.
    if (covered.has(item.id)) continue;
    big.push(item);
    perTeam.set(team, used + 1);
    (related.get(item.id) ?? []).forEach(other => covered.add(other.id));
  }

  const teams = new Map<string, NewsItem[]>();
  for (const item of items) {
    if (!item.team || big.includes(item)) continue;
    teams.set(item.team, [...(teams.get(item.team) ?? []), item]);
  }
  return [
    { label: 'Big News', items: big },
    ...Array.from(teams, ([label, stories]) => ({ label, items: stories.slice(0, TEAM_COUNT) })),
  ].filter(section => section.items.length > 0);
}
