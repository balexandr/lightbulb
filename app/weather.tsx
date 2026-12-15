import { Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedView } from '@/components/themed-view';
import { WeatherPage } from '@/components/WeatherPage';
import { CITY_REGIONS, Region, REGION_LABELS } from '@/constants/newsConfig';
import { useWeather } from '@/hooks/use-weather';

// The week's weather, its own page: reached from the temperature beside
// the date, or a warning on the front page.
export default function WeatherScreen() {
  const { region: asked } = useLocalSearchParams<{ region?: string }>();
  const region = CITY_REGIONS.includes(asked as Region) ? (asked as Region) : 'unspecified';
  const weather = useWeather(true, region);
  const insets = useSafeAreaInsets();
  const city = region === 'unspecified' ? '' : REGION_LABELS[region].replace(/^the /, '');
  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen options={{ title: city ? `${city} Weather` : 'Weather' }} />
      <WeatherPage state={weather} bottomInset={insets.bottom} />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
});
