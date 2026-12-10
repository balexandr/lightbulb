import { StanceBucket } from '@/services/preferencesService';

// Code-level backstop for the §14.5 rule in the relevance prompt: the
// reader's political leaning may steer which part of a story the answer
// focuses on, but the answer may never name it ("libertarian-leaning
// observers who track...", "progressive priorities") - describing what a
// reader's group thinks assigns them an opinion. The model follows that
// instruction most of the time, not all of it, so this checks every fresh
// answer. Words the story summary itself uses (a party in the news, say)
// are fine.

const NOUNS = '(?:voters?|observers?|readers?|americans|people|residents|communities|perspectives?|priorities|concerns|views?|values|circles|groups?)';

// "moderate" and "liberal" are also ordinary adjectives ("a moderate
// increase", "liberal use of"), so for those only the group forms count.
const STANCE_PATTERNS: Record<Exclude<StanceBucket, 'unspecified'>, RegExp> = {
  conservative: /\bconservatives?(?:-leaning)?\b/gi,
  progressive: /\bprogressives?(?:-leaning)?\b/gi,
  libertarian: /\blibertarians?(?:-leaning)?\b/gi,
  liberal: new RegExp(`\\bliberals\\b|\\bliberal(?:-leaning)?\\s+${NOUNS}\\b|\\bliberal-leaning\\b`, 'gi'),
  moderate: new RegExp(`\\bmoderates\\b|\\bmoderate(?:-leaning)?\\s+${NOUNS}\\b|\\bmoderate-leaning\\b`, 'gi'),
};

const ALWAYS = /\byour (?:political )?(?:leaning|politics|values|ideology|political views)\b/gi;

function matches(text: string, pattern: RegExp): string[] {
  return [...text.matchAll(new RegExp(pattern.source, pattern.flags))].map(m => m[0].toLowerCase());
}

// The leaning words in `text` that the summary didn't already use.
export function findLeaningTalk(text: string, stance: StanceBucket, summary: string): string[] {
  const inSummary = summary.toLowerCase();
  const found = [...matches(text, ALWAYS)];
  if (stance !== 'unspecified') {
    found.push(...matches(text, STANCE_PATTERNS[stance]).filter(word => !inSummary.includes(word.replace(/-leaning$/, ''))));
  }
  return [...new Set(found)];
}

// Last resort when a rewrite still slips: drop the sentences that do it.
export function stripLeaningSentences(text: string, stance: StanceBucket, summary: string): string {
  return text
    .split(/(?<=[.!?])\s+/)
    .filter(sentence => findLeaningTalk(sentence, stance, summary).length === 0)
    .join(' ')
    .trim();
}
