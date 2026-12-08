import { PreferenceBucket } from '@/services/preferencesService';

// §19.1 "See It As"/"compare to the generic version": a small,
// fixed set of comparison lenses - not every possible bucket combination
// (age × stance × region × gender is a huge space), just enough to make
// "the same story lands differently for different people" (§16.1)
// directly visible. Deliberately the same two non-"unspecified" buckets
// scripts/golden-set-check.js already treats as its persuasion-guardrail
// stress test (the "sharpest test" scenario) - kept as a separate literal
// there rather than imported from here because that script deliberately
// has no build step/TS runtime (see its own file header comment), not
// because the two lists are meant to drift. Update both together.
//
// Data only - the `lensPresetsExcluding` helper over this data lives in
// utils/lensPresets.ts, same split this app already draws between
// constants/newsConfig.ts (data) and utils/sourceTrust.ts (display logic
// over that data).
export interface LensPreset {
  // Stable, never shown to the user - what IlluminateModal actually keys
  // its per-lens state on, so a future copy edit to `label` can't silently
  // merge two lenses into one state slot the way keying by label would.
  id: string;
  label: string;
  bucket: PreferenceBucket;
}

export const LENS_PRESETS: LensPreset[] = [
  {
    id: 'general',
    label: 'General (no preferences set)',
    bucket: { age: 'unspecified', stance: 'unspecified', region: 'unspecified', gender: 'unspecified' },
  },
  {
    id: 'progressive-25-34',
    label: 'Progressive, 25-34',
    bucket: { age: '25-34', stance: 'progressive', region: 'unspecified', gender: 'unspecified' },
  },
  {
    id: 'conservative-55-64',
    label: 'Conservative, 55-64',
    bucket: { age: '55-64', stance: 'conservative', region: 'unspecified', gender: 'unspecified' },
  },
];

// The one lens IlluminateModal diffs against the reader's own explanation
// instead of just showing plain text - named explicitly rather than
// identified positionally (`LENS_PRESETS[0]`), so reordering this array
// can't silently change which lens gets the diff treatment.
export const GENERAL_LENS_PRESET = LENS_PRESETS[0];
