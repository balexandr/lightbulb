import { LENS_PRESETS } from '@/constants/lensPresets';

import { lensPresetsExcluding } from './lensPresets';

describe('lensPresetsExcluding', () => {
  it('returns every preset when no bucket is given', () => {
    expect(lensPresetsExcluding(undefined)).toEqual(LENS_PRESETS);
  });

  it('returns every preset when the given bucket matches none of them', () => {
    const bucket = { age: '18-24' as const, stance: 'libertarian' as const, region: 'chicago' as const, gender: 'unspecified' as const };
    expect(lensPresetsExcluding(bucket)).toEqual(LENS_PRESETS);
  });

  it('filters out the one preset matching the reader\'s own current bucket', () => {
    const bucket = { age: '25-34' as const, stance: 'progressive' as const, region: 'unspecified' as const, gender: 'unspecified' as const };

    const result = lensPresetsExcluding(bucket);

    expect(result).toHaveLength(LENS_PRESETS.length - 1);
    expect(result.find(preset => preset.label === 'Progressive, 25-34')).toBeUndefined();
  });
});
