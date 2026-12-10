import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { ActivityIndicator, StyleSheet, TouchableOpacity, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Colors, Divider } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { TodayStory } from '@/services/todayService';

export type TodayState =
  | { status: 'hidden' }
  | { status: 'needs-city' }
  | { status: 'loading' }
  | { status: 'ready'; stories: TodayStory[] };

interface TodayCardProps {
  state: TodayState;
  onPickCity: () => void;
  onOpenStory: (story: TodayStory) => void;
}

export function TodayCard({ state, onPickCity, onOpenStory }: TodayCardProps) {
  const colors = Colors[useColorScheme() ?? 'light'];
  if (state.status === 'hidden') return null;

  return (
    <View style={[styles.card, { backgroundColor: colors.accentSoft }]}>
      <View style={styles.heading}>
        <MaterialIcons name="lightbulb" size={18} color={colors.accent} />
        <ThemedText style={styles.title} accessibilityRole="header">What affects you today</ThemedText>
      </View>

      {state.status === 'needs-city' && (
        <TouchableOpacity style={styles.row} onPress={onPickCity} accessibilityRole="button">
          <ThemedText style={styles.impact}>Pick your city to see the stories that touch your life.</ThemedText>
          <ThemedText style={styles.action}>Choose city</ThemedText>
        </TouchableOpacity>
      )}

      {state.status === 'loading' && (
        <View style={styles.loading}>
          <ActivityIndicator size="small" color={colors.accent} />
          <ThemedText style={styles.note}>Reading today&apos;s stories…</ThemedText>
        </View>
      )}

      {state.status === 'ready' && state.stories.length === 0 && (
        <ThemedText style={[styles.note, styles.row]}>Nothing big for you so far today.</ThemedText>
      )}

      {state.status === 'ready' && state.stories.map((story, i) => (
        <TouchableOpacity
          key={story.item.id}
          style={[styles.row, i > 0 && styles.divided]}
          onPress={() => onOpenStory(story)}
          accessibilityRole="button"
          accessibilityHint="Explains this story"
        >
          <ThemedText style={styles.impact}>{story.impact}</ThemedText>
          <ThemedText style={styles.source} numberOfLines={1}>
            {story.item.source.name} · {story.item.title}
          </ThemedText>
        </TouchableOpacity>
      ))}

      {state.status === 'ready' && state.stories.length > 0 && (
        <ThemedText style={styles.disclaimer}>Explained by AI, which can be wrong. Not professional advice.</ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginTop: 12,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
    borderRadius: 12,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
  },
  row: {
    paddingVertical: 10,
  },
  divided: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Divider,
  },
  disclaimer: {
    fontSize: 12,
    lineHeight: 18,
    opacity: 0.65,
    paddingBottom: 8,
  },
  impact: {
    fontSize: 16,
    lineHeight: 23,
  },
  action: {
    fontSize: 14,
    fontWeight: '600',
    marginTop: 4,
    textDecorationLine: 'underline',
  },
  source: {
    fontSize: 12,
    lineHeight: 18,
    opacity: 0.65,
    marginTop: 3,
  },
  loading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
  },
  note: {
    fontSize: 14,
    opacity: 0.75,
  },
});
