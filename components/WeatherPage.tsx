import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { RefObject, useState } from 'react';
import { NativeScrollEvent, NativeSyntheticEvent, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';

import { BulbLoader } from '@/components/BulbLoader';
import { ThemedText } from '@/components/themed-text';
import { Colors, Divider, HeadlineFont } from '@/constants/theme';
import { WeatherState } from '@/hooks/use-weather';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { currentHour, WeatherAlert, WeatherDay } from '@/utils/weather';

// iOS's own warning colors, worst first.
export const ALERT_COLORS: Record<WeatherAlert['severity'], { light: string; dark: string }> = {
  Extreme: { light: '#FF3B30', dark: '#FF453A' },
  Severe: { light: '#FF3B30', dark: '#FF453A' },
  Moderate: { light: '#FF9500', dark: '#FF9F0A' },
  Minor: { light: '#FFCC00', dark: '#FFD60A' },
  Unknown: { light: '#8E8E93', dark: '#98989D' },
};

interface WeatherPageProps {
  state: WeatherState;
  cityName: string;
  listRef?: RefObject<ScrollView | null>;
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  bottomInset?: number;
}

const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

// "until 7 AM", or "until Wed 7 AM" past today.
export function untilLabel(iso: string, now = new Date()): string {
  const when = new Date(iso);
  const sameDay = when.toDateString() === now.toDateString();
  const time = when.toLocaleTimeString('en-US', { hour: 'numeric', ...(when.getMinutes() ? { minute: '2-digit' } : {}) });
  return `until ${sameDay ? '' : `${when.toLocaleDateString('en-US', { weekday: 'short' })} `}${time}`;
}

// "Wed", from the day itself: the Weather Service sometimes says "Christmas Day".
const weekday = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short' });

const temps = (day: WeatherDay) => [day.high, day.low].filter((value): value is number => value !== undefined).map(value => `${value}°`).join(' / ');

function Alert({ alert }: { alert: WeatherAlert }) {
  const scheme = useColorScheme() ?? 'light';
  const [open, setOpen] = useState(false);
  const color = ALERT_COLORS[alert.severity][scheme];
  const more = alert.description || alert.instruction;
  return (
    <TouchableOpacity
      style={[styles.alert, { borderLeftColor: color }]}
      onPress={() => setOpen(now => !now)}
      disabled={!more}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={`${alert.event}${alert.ends ? `, ${untilLabel(alert.ends)}` : ''}`}
      accessibilityHint={more ? (open ? 'Hides the details' : 'Shows the details') : undefined}
    >
      <View style={styles.alertTop}>
        <MaterialCommunityIcons name="alert" size={18} color={color} />
        <ThemedText style={styles.alertEvent}>{alert.event}</ThemedText>
        {more && <MaterialCommunityIcons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={Colors[scheme].text} style={styles.faint} />}
      </View>
      {alert.ends && <ThemedText style={styles.meta}>{untilLabel(alert.ends)}</ThemedText>}
      {open && (
        <>
          {alert.description && <ThemedText style={styles.alertText}>{alert.description}</ThemedText>}
          {alert.instruction && <ThemedText style={[styles.alertText, styles.bold]}>{alert.instruction}</ThemedText>}
        </>
      )}
    </TouchableOpacity>
  );
}

export function WeatherPage({ state, cityName, listRef, onScroll, bottomInset = 0 }: WeatherPageProps) {
  const scheme = useColorScheme() ?? 'light';
  const colors = Colors[scheme];

  if (state.status !== 'ready') {
    return (
      <View style={styles.empty}>
        {state.status === 'loading' ? <BulbLoader /> : <ThemedText style={styles.emptyText}>Couldn&apos;t load the weather. Check your connection.</ThemedText>}
      </View>
    );
  }

  const { days, alerts, hours, updated } = state.forecast;
  const now = currentHour(hours);
  const [today, ...week] = days;
  return (
    <ScrollView ref={listRef} testID="weather-list" onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={{ paddingBottom: bottomInset + 24 }}>
      {alerts.length > 0 && (
        <View style={styles.alerts} accessibilityLabel="Weather warnings">
          {alerts.map(alert => (
            <Alert key={alert.id} alert={alert} />
          ))}
        </View>
      )}

      {today && (
        <>
          <View style={[styles.heading, { borderTopColor: colors.text }]}>
            <ThemedText style={styles.headingTitle} accessibilityRole="header">
              {cityName}
            </ThemedText>
            {now && <ThemedText style={styles.headingNote}>Now {now.summary.toLowerCase()}</ThemedText>}
          </View>

          <View
            style={styles.today}
            accessible
            accessibilityLabel={`${now ? `Now ${now.temperature} degrees. ` : ''}${today.name}: ${today.summary}, ${temps(today)}${today.rain ? `, ${today.rain}% chance of rain` : ''}`}
          >
            <MaterialCommunityIcons name={now?.icon ?? today.icon} size={56} color={colors.text} />
            <View style={styles.words}>
              <ThemedText style={styles.todayTemps}>{now ? `${now.temperature}°` : temps(today)}</ThemedText>
              <ThemedText style={styles.todaySummary}>
                {now ? `${today.name} ${temps(today)} · ` : `${today.name} · `}
                {today.summary}
                {today.rain ? ` · ${today.rain}%` : ''}
              </ThemedText>
            </View>
          </View>
          {today.detail && <ThemedText style={styles.detail}>{today.detail}</ThemedText>}
          {today.night && (
            <ThemedText style={styles.detail}>
              <ThemedText style={styles.bold}>Tonight: </ThemedText>
              {today.night.detail ?? today.night.summary}
            </ThemedText>
          )}

          {week.length > 0 && (
            <View style={styles.week}>
              {week.map(day => (
                <View key={day.date + day.name} style={styles.day} accessible accessibilityLabel={`${day.name}: ${day.summary}, ${temps(day)}${day.rain ? `, ${day.rain}% chance of rain` : ''}`}>
                  <ThemedText style={styles.dayName}>{weekday(day.date)}</ThemedText>
                  <MaterialCommunityIcons name={day.icon} size={24} color={colors.text} />
                  <ThemedText style={styles.daySummary} numberOfLines={1}>
                    {day.summary}
                  </ThemedText>
                  <ThemedText style={styles.dayRain}>{day.rain ? `${day.rain}%` : ''}</ThemedText>
                  <ThemedText style={styles.dayTemps}>{temps(day)}</ThemedText>
                </View>
              ))}
            </View>
          )}
          <ThemedText style={styles.credit}>From the National Weather Service{updated ? `, updated ${clock(updated)}` : ''}.</ThemedText>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  alerts: {
    marginHorizontal: 16,
    marginTop: 16,
    gap: 10,
  },
  alert: {
    borderLeftWidth: 4,
    paddingLeft: 12,
    paddingVertical: 6,
  },
  alertTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  alertEvent: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
  },
  alertText: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
  },
  heading: {
    borderTopWidth: 3,
    marginHorizontal: 16,
    marginTop: 22,
    paddingTop: 10,
    paddingBottom: 4,
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  headingTitle: {
    fontFamily: HeadlineFont,
    fontSize: 21,
    lineHeight: 28,
    letterSpacing: -0.5,
  },
  headingNote: {
    fontSize: 13,
    opacity: 0.6,
  },
  today: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginHorizontal: 16,
    marginTop: 10,
  },
  words: {
    flex: 1,
  },
  todayTemps: {
    fontFamily: HeadlineFont,
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: -0.8,
  },
  todaySummary: {
    fontSize: 15,
    lineHeight: 20,
  },
  detail: {
    marginHorizontal: 16,
    marginTop: 10,
    fontSize: 14,
    lineHeight: 20,
    opacity: 0.8,
  },
  bold: {
    fontWeight: '700',
  },
  week: {
    marginHorizontal: 16,
    marginTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Divider,
  },
  day: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Divider,
  },
  dayName: {
    width: 38,
    fontSize: 15,
    fontWeight: '600',
  },
  daySummary: {
    flex: 1,
    fontSize: 14,
    opacity: 0.75,
  },
  dayRain: {
    width: 36,
    fontSize: 13,
    textAlign: 'right',
    opacity: 0.65,
  },
  dayTemps: {
    width: 86,
    paddingRight: 2,
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'right',
  },
  meta: {
    fontSize: 13,
    lineHeight: 18,
    opacity: 0.65,
    marginTop: 2,
  },
  faint: {
    opacity: 0.5,
  },
  credit: {
    marginHorizontal: 16,
    marginTop: 10,
    fontSize: 12,
    lineHeight: 18,
    opacity: 0.65,
  },
  empty: {
    padding: 40,
    alignItems: 'center',
  },
  emptyText: {
    opacity: 0.6,
    textAlign: 'center',
  },
});
