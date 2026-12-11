import { Besley_700Bold } from '@expo-google-fonts/besley/700Bold';
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import 'react-native-reanimated';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { Colors } from '@/constants/theme';
import { ThemePreferenceProvider } from '@/hooks/theme-preference';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { cacheService } from '@/services/cacheService';
import { purchasesService } from '@/services/purchasesService';

export const unstable_settings = {
  anchor: 'index',
};

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemePreferenceProvider>
        <AppShell />
      </ThemePreferenceProvider>
    </GestureHandlerRootView>
  );
}

// Separate from RootLayout so useColorScheme reads the Appearance setting
// from the provider above it.
function AppShell() {
  const colorScheme = useColorScheme();
  const [fontLoaded, fontError] = useFonts({ Besley_700Bold });

  useEffect(() => {
    cacheService.clearExpiredCache();
    // Configure RevenueCat at launch so renewals/expiries sync early. No-op
    // on web or when no EXPO_PUBLIC_REVENUECAT_* key is set.
    purchasesService.init();
  }, []);

  // Phones wait a moment for the font (it's in the app, not downloaded);
  // the web swaps it in.
  if (!fontLoaded && !fontError && Platform.OS !== 'web') return null;

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack
        // Each page has its own big title, so the bar is just a way back.
        screenOptions={{
          headerTitle: '',
          headerBackTitle: 'Back',
          headerShadowVisible: false,
          headerTintColor: Colors[colorScheme ?? 'light'].text,
          headerStyle: { backgroundColor: Colors[colorScheme ?? 'light'].background },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="preferences" options={{ title: 'Preferences' }} />
      </Stack>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
    </ThemeProvider>
  );
}
