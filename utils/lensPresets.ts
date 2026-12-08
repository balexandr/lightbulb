import { LENS_PRESETS, LensPreset } from '@/constants/lensPresets';
import { bucketKey, PreferenceBucket } from '@/services/preferencesService';

// Delegates to the same field list cacheService.ts's cache-key segment
// uses, so "same bucket" can't drift between the two meanings as
// PreferenceBucket's fields change.
function bucketsEqual(a: PreferenceBucket, b: PreferenceBucket): boolean {
  return bucketKey(a) === bucketKey(b);
}

// Comparing a reader's own current lens against itself is never useful -
// filters it out of whatever list a caller is about to render as choices.
export function lensPresetsExcluding(bucket: PreferenceBucket | undefined): LensPreset[] {
  if (!bucket) {
    return LENS_PRESETS;
  }
  return LENS_PRESETS.filter(preset => !bucketsEqual(preset.bucket, bucket));
}

const EMPTY_IMPACT_FALLBACK = 'No specific personal relevance identified for your stated preferences.';

// Shared trim/fallback for RelevanceLayer.impact text - a fresh generation
// is guaranteed non-empty (schema enforced), but a cache read isn't, so
// every renderer of impact text (IlluminateModal, LensCompareSection) goes
// through this instead of each inlining its own blank-string guard.
export function describeImpact(impact: string): string {
  return impact.trim() || EMPTY_IMPACT_FALLBACK;
}
