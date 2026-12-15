import { Besley_700Bold } from '@expo-google-fonts/besley/700Bold';
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import { ErrorBoundaryProps, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity } from 'react-native';
import 'react-native-reanimated';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AccentColor, Colors, OnAccent } from '@/constants/theme';
import { logger } from '@/utils/logger';
import { ThemePreferenceProvider } from '@/hooks/theme-preference';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { cacheService } from '@/services/cacheService';
import { purchasesService } from '@/services/purchasesService';

export const unstable_settings = {
  anchor: 'index',
};

// If a page breaks, this shows instead of a frozen or closed app.
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    logger.error('A page broke:', error);
  }, [error]);
  return (
    <ThemedView style={styles.broken}>
      <ThemedText type="title" accessibilityRole="header">Something went wrong</ThemedText>
      <ThemedText style={styles.brokenText}>That page hit a snag. Your settings are safe.</ThemedText>
      <TouchableOpacity style={styles.tryAgain} onPress={retry} accessibilityRole="button">
        <Text style={styles.tryAgainText}>Try again</Text>
      </TouchableOpacity>
    </ThemedView>
  );
}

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
        <Stack.Screen name="weather" options={{ title: 'Weather', presentation: 'modal' }} />
      </Stack>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  broken: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 12,
  },
  brokenText: {
    textAlign: 'center',
    opacity: 0.7,
  },
  tryAgain: {
    backgroundColor: AccentColor,
    borderRadius: 24,
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 28,
    marginTop: 8,
  },
  tryAgainText: {
    color: OnAccent,
    fontSize: 16,
    fontWeight: '600',
  },
});
