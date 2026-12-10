import { PreferenceBucket } from '@/services/preferencesService';
import { AIExplanation } from '@/types/news';

import { explanationShareMessage } from './shareMessage';

const now = new Date(2026, 11, 10, 12);
const explanation = { summary: 'The summary.', impact: 'The impact.', level: 'direct' } as AIExplanation;
const bucket: PreferenceBucket = { age: 'unspecified', stance: 'unspecified', region: 'philadelphia', gender: 'unspecified' };
const build = (b?: PreferenceBucket, extra: Partial<AIExplanation> = {}) =>
  explanationShareMessage({ title: 'T', url: 'https://example.com/a', explanation: { ...explanation, ...extra }, bucket: b }, now);

it('has the story, who it matters to, and the links', () => {
  expect(build(bucket)).toBe(
    "T\n\nThe summary.\n\nWhy it matters in Philadelphia: The impact.\n\nExplained by AI, which can be wrong. Check the full story before acting on it.\n\nFull story: https://example.com/a\n\nYour city's news, explained, by Lightbulb: https://getlightbulb.app"
  );
});

it('says when it was written for an age', () => {
  expect(build({ ...bucket, age: '25-34' })).toContain("Why it matters if you're 25-34 in Philadelphia: The impact.");
});

it('leaves out wording shaped by politics or gender', () => {
  for (const b of [{ ...bucket, stance: 'conservative' }, { ...bucket, gender: 'woman' }] as PreferenceBucket[]) {
    expect(build(b)).not.toContain('The impact.');
    expect(build(b)).toContain('The summary.');
  }
});

it('leaves out a "no effect on you" answer', () => {
  expect(build(bucket, { level: 'none' })).not.toContain('The impact.');
});

it('reads naturally without a city', () => {
  expect(build()).toContain('Why it matters: The impact.');
  expect(build({ ...bucket, region: 'outside-us' })).toContain('Why it matters: The impact.');
});

it('adds a deadline that is still ahead', () => {
  const deadline = { date: '2026-12-15', action: 'Enroll in a Pennie plan' };
  expect(build(bucket, { deadline })).toContain("Don't miss: Enroll in a Pennie plan (by Tuesday, December 15)");
  expect(build(bucket, { deadline: { ...deadline, date: '2026-12-01' } })).not.toContain("Don't miss");
});
