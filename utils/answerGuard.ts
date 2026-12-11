// Code-level check on fresh AI answers, like leaningGuard and yearGuard:
// the prompt forbids all of this, and the model mostly listens. Each
// problem is phrased as an instruction, because it's fed straight back to
// the model as the rewrite request.

const FINISHED = /[.!?…]["'”’)\]]*$/;
const MAX_IMPACT_WORDS = 55;

// Robot phrasing seen in real output (2026-12-09).
const ROBOTIC = /\b(?:stated|specified) (?:region|location|age|context|preferences?)|\b(?:your|the) age (?:group|range|cohort|bracket)\b|\bespecially touch\b|\bgeneral public\b|\bthe summary\b|\bas (?:a|an|someone) [^.,]{0,60}(?:,|\byou\b)/i;

// True when the text stops mid-sentence. Seen for real: a stray quote mark
// inside the model's JSON ends the string early.
export function isUnfinished(text: string): boolean {
  return !FINISHED.test(text.trim());
}

export function findImpactProblems(impact: string, level?: 'direct' | 'some' | 'none'): string[] {
  const problems: string[] = [];
  if (level === 'none' && !impact.startsWith('This mostly matters to')) problems.push('begin with "This mostly matters to" and only name who');
  if (isUnfinished(impact)) problems.push('finish every sentence, and use no quotation marks');
  const robotic = impact.match(ROBOTIC);
  if (robotic) problems.push(`drop "${robotic[0].trim()}": speak to the reader as "you" without describing them or mentioning a summary`);
  if (impact.trim().split(/\s+/).length > MAX_IMPACT_WORDS) problems.push('cut it to 45 words or fewer');
  return problems;
}

// Last resort when a rewrite is still cut off: keep the whole sentences.
// A lone fragment is kept, since something beats an empty box.
export function dropUnfinishedSentence(text: string): string {
  const trimmed = text.trim();
  if (!isUnfinished(trimmed)) return trimmed;
  const whole = trimmed.match(/^[\s\S]*[.!?…]["'”’)\]]*(?=\s)/);
  return whole ? whole[0].trim() : trimmed;
}

// Sports rules and standings the model fills in from memory, which is out
// of date or wrong for the case. Seen for real (2026-12-10): a drafted
// player joining "if he clears waivers".
const SPORTS_MEMORY = ['waivers', 'salary cap', 'cap space', 'contract', 'playoff', 'standings', 'first place', 'last place', 'major league', '40-man', 'draft pick', 'trade deadline', 'injured reserve', 'injured list', 'free agen'];

// Cuts each sentence that leans on one the summary never mentions.
export function dropRememberedSports(text: string, summary: string): string {
  const known = summary.toLowerCase();
  const sentences = text.match(/[^.!?]+(?:[.!?]+(?!\s|$)[^.!?]*)*[.!?]*/g) ?? [];
  return sentences.filter(s => !SPORTS_MEMORY.some(term => s.toLowerCase().includes(term) && !known.includes(term))).join('').trim();
}
