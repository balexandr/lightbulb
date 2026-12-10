import AsyncStorage from '@react-native-async-storage/async-storage';

import { logger } from '@/utils/logger';

// The reader's Appearance choice in Settings. 'system' follows the device.
export type ThemePreference = 'system' | 'light' | 'dark';

const STORAGE_KEY = '@lightbulb_theme_preference';
const VALID: readonly ThemePreference[] = ['system', 'light', 'dark'];

export function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === 'string' && (VALID as readonly string[]).includes(value);
}

export const themePreferenceService = {
  async get(): Promise<ThemePreference> {
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEY);
      return isThemePreference(stored) ? stored : 'system';
    } catch (error) {
      logger.error('Error reading theme preference:', error);
      return 'system';
    }
  },

  async set(preference: ThemePreference): Promise<void> {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, preference);
    } catch (error) {
      logger.error('Error saving theme preference:', error);
    }
  },
};
