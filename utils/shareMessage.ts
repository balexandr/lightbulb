import { SITE_URL } from '@/constants/links';
import { REGION_LABELS } from '@/constants/newsConfig';
import { PreferenceBucket } from '@/services/preferencesService';
import { AIExplanation } from '@/types/news';
import { daysUntil, parseDay } from '@/utils/deadlines';

// The text a reader sends a friend about a story. Plain text, and true
// for the friend too: the personal part says who it was written for.
export function explanationShareMessage(
  { title, url, explanation, bucket }: { title: string; url?: string; explanation: AIExplanation; bucket?: PreferenceBucket },
  now: Date = new Date()
): string {
  return [
    title,
    explanation.summary.trim(),
    personalPart(explanation, bucket),
    deadlinePart(explanation, now),
    explanation.basis !== 'blurb' && 'Explained by AI, which can be wrong. Check the full story before acting on it.',
    url && `Full story: ${url}`,
    `Your city's news, explained, by Lightbulb: ${SITE_URL}`,
  ].filter(Boolean).join('\n\n');
}

function personalPart({ impact, level }: AIExplanation, bucket?: PreferenceBucket): string | null {
  const text = impact.trim();
  if (!text || level === 'none') return null;
  // Never hand a friend wording shaped by the reader's politics or gender.
  if (bucket && (bucket.stance !== 'unspecified' || bucket.gender !== 'unspecified')) return null;

  const place = bucket && placeName(bucket.region);
  const age = bucket && bucket.age !== 'unspecified' ? bucket.age : null;
  const who = age ? ` if you're ${age}${place ? ` in ${place}` : ''}` : place ? ` in ${place}` : '';
  return `Why it matters${who}: ${text}`;
}

function placeName(region: PreferenceBucket['region']): string | null {
  if (region === 'unspecified' || region === 'outside-us') return null;
  return REGION_LABELS[region];
}

// A real date, not "Tomorrow" - a text gets read later than it's sent.
function deadlinePart({ deadline }: AIExplanation, now: Date): string | null {
  const day = deadline && parseDay(deadline.date);
  if (!deadline || !day || (daysUntil(deadline.date, now) ?? -1) < 0) return null;
  return `Don't miss: ${deadline.action} (by ${day.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })})`;
}
