import { router, Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { WeatherPage } from '@/components/WeatherPage';
import { CITY_REGIONS, Region, REGION_LABELS } from '@/constants/newsConfig';
import { useWeather } from '@/hooks/use-weather';

// The week's weather, slid up over the paper from the temperature beside
// the date (or a warning on the front page). Swipe down or Done to close.
export default function WeatherScreen() {
  const { region: asked } = useLocalSearchParams<{ region?: string }>();
  const region = CITY_REGIONS.includes(asked as Region) ? (asked as Region) : 'unspecified';
  const weather = useWeather(true, region);
  const insets = useSafeAreaInsets();
  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <TouchableOpacity onPress={() => router.back()} accessibilityRole="button" hitSlop={10}>
              <ThemedText style={styles.done}>Done</ThemedText>
            </TouchableOpacity>
          ),
        }}
      />
      <WeatherPage state={weather} cityName={region === 'unspecified' ? '' : REGION_LABELS[region].replace(/^the /, '')} bottomInset={insets.bottom} />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  done: {
    fontSize: 17,
    fontWeight: '600',
  },
});
