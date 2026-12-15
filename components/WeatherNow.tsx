import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ALERT_COLORS, untilLabel } from '@/components/WeatherPage';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { WeatherState } from '@/hooks/use-weather';
import { currentHour } from '@/utils/weather';

// The temperature beside the date: what it's like out, a tap from the week.
export function WeatherNow({ state, onPress }: { state: WeatherState; onPress: () => void }) {
  const colors = Colors[useColorScheme() ?? 'light'];
  if (state.status !== 'ready') return null;
  const now = currentHour(state.forecast.hours);
  const today = state.forecast.days[0];
  const temperature = now?.temperature ?? today?.high ?? today?.low;
  if (temperature === undefined) return null;
  const icon = now?.icon ?? today!.icon;
  return (
    <TouchableOpacity
      style={styles.now}
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={`${temperature} degrees, ${(now?.summary ?? today!.summary).toLowerCase()}`}
      accessibilityHint="Opens the weather"
    >
      <MaterialCommunityIcons name={icon} size={16} color={colors.text} />
      <ThemedText style={styles.temperature}>{temperature}°</ThemedText>
    </TouchableOpacity>
  );
}

// The worst weather warning, atop the front page while one's in force.
export function WeatherWarning({ state, onPress }: { state: WeatherState; onPress: () => void }) {
  const scheme = useColorScheme() ?? 'light';
  if (state.status !== 'ready' || !state.forecast.alerts.length) return null;
  const [worst, ...rest] = state.forecast.alerts;
  const color = ALERT_COLORS[worst.severity][scheme];
  const until = worst.ends ? untilLabel(worst.ends) : '';
  return (
    <TouchableOpacity
      style={[styles.warning, { borderLeftColor: color }]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${worst.event}${until ? `, ${until}` : ''}${rest.length ? `, and ${rest.length} more` : ''}`}
      accessibilityHint="Opens the weather"
    >
      <MaterialCommunityIcons name="alert" size={18} color={color} />
      <View style={styles.warningWords}>
        <ThemedText style={[styles.warningText, styles.bold]} numberOfLines={1}>
          {worst.event}
          {rest.length ? ` · +${rest.length}` : ''}
        </ThemedText>
        {until ? <ThemedText style={styles.until}>{until}</ThemedText> : null}
      </View>
      <MaterialCommunityIcons name="chevron-right" size={20} color={Colors[scheme].text} style={styles.faint} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  now: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  temperature: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  warning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 12,
    paddingLeft: 10,
    paddingVertical: 8,
    borderLeftWidth: 4,
  },
  warningWords: {
    flex: 1,
  },
  warningText: {
    fontSize: 15,
    lineHeight: 20,
  },
  until: {
    fontSize: 13,
    lineHeight: 18,
    opacity: 0.65,
  },
  bold: {
    fontWeight: '700',
  },
  faint: {
    opacity: 0.5,
  },
});
