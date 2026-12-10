import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import 'react-native-reanimated';

import { ThemePreferenceProvider } from '@/hooks/theme-preference';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { cacheService } from '@/services/cacheService';
import { purchasesService } from '@/services/purchasesService';

export const unstable_settings = {
  anchor: '(tabs)',
};

export default function RootLayout() {
  return (
    <ThemePreferenceProvider>
      <AppShell />
    </ThemePreferenceProvider>
  );
}

// Separate from RootLayout so useColorScheme reads the Appearance setting
// from the provider above it.
function AppShell() {
  const colorScheme = useColorScheme();

  useEffect(() => {
    cacheService.clearExpiredCache();
    // Configure RevenueCat at launch so renewals/expiries sync early. No-op
    // on web or when no EXPO_PUBLIC_REVENUECAT_* key is set.
    purchasesService.init();
  }, []);

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      </Stack>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
    </ThemeProvider>
  );
}
