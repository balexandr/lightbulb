import AsyncStorage from '@react-native-async-storage/async-storage';

import { isThemePreference, themePreferenceService } from './themePreferenceService';

describe('themePreferenceService', () => {
  afterEach(async () => {
    await AsyncStorage.clear();
  });

  it('defaults to system when nothing is stored', async () => {
    expect(await themePreferenceService.get()).toBe('system');
  });

  it('round-trips a saved choice', async () => {
    await themePreferenceService.set('dark');
    expect(await themePreferenceService.get()).toBe('dark');
  });

  it('ignores a corrupted stored value', async () => {
    await AsyncStorage.setItem('@lightbulb_theme_preference', 'purple');
    expect(await themePreferenceService.get()).toBe('system');
  });

  it('validates values', () => {
    expect(isThemePreference('light')).toBe(true);
    expect(isThemePreference('sepia')).toBe(false);
    expect(isThemePreference(undefined)).toBe(false);
  });
});
