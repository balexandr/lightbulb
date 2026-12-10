import { useColorScheme as useRNColorScheme } from 'react-native';

import { useThemePreference } from '@/hooks/theme-preference';

// The reader's Settings > Appearance choice wins; 'system' follows the device.
export function useColorScheme() {
  const { preference } = useThemePreference();
  const system = useRNColorScheme();
  return preference === 'system' ? system : preference;
}
