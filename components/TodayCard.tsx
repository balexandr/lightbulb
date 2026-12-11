import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { ArticleImage } from '@/components/ArticleImage';
import { Bulb } from '@/components/Bulb';
import { removeAction, SwipeToRemove, tapped } from '@/components/SwipeToRemove';
import { ThemedText } from '@/components/themed-text';
import { AccentColor, Colors, Divider, HeadlineFont, OnAccent } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { TodayStory } from '@/services/todayService';
import { firstSentence, splitKeyPhrase } from '@/utils/keyPhrase';
import { splitAtLineBreaks } from '@/utils/lineBreakSpaces';

export type TodayState =
  | { status: 'hidden' }
  | { status: 'needs-city' }
  | { status: 'loading' }
  | { status: 'ready'; stories: TodayStory[] };

interface TodayCardProps {
  state: TodayState;
  onPickCity: () => void;
  onOpenStory: (story: TodayStory) => void;
  // The reader says this one doesn't affect them.
  onRemove: (story: TodayStory) => void;
}

// One highlighter stroke per story, on the part that matters most.
function Highlighted({ text }: { text: string }) {
  const { before, key, after } = splitKeyPhrase(text);
  const [lines, setLines] = useState<string[]>([]);
  return (
    <ThemedText
      style={styles.impact}
      numberOfLines={5}
      onTextLayout={event => {
        const next = event.nativeEvent.lines.map(line => line.text);
        setLines(current => (current.join('\n') === next.join('\n') ? current : next));
      }}
    >
      {before}
      {splitAtLineBreaks(text, key, before.length, lines).map((run, i) => (
        <Text key={i} style={run.highlighted && styles.key}>{run.text}</Text>
      ))}
      {after}
    </ThemedText>
  );
}

export function TodayCard({ state, onPickCity, onOpenStory, onRemove }: TodayCardProps) {
  const colors = Colors[useColorScheme() ?? 'light'];
  if (state.status === 'hidden') return null;

  return (
    <View style={styles.card}>
      <View style={[styles.heading, { borderTopColor: colors.text }]}>
        <ThemedText style={styles.title} accessibilityRole="header">What affects you today</ThemedText>
        <View style={styles.bulb}>
          <Bulb size={18} color={OnAccent} />
        </View>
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
        <View key={story.item.id} style={i > 0 && styles.divided}>
          <SwipeToRemove label={story.item.title} onRemove={() => onRemove(story)}>
            <TouchableOpacity
              style={[styles.row, styles.story]}
              onPress={tapped(() => onOpenStory(story))}
              accessibilityRole="button"
              accessibilityHint="Explains this story"
              {...removeAction(() => onRemove(story))}
            >
              <View style={styles.words}>
                <Highlighted text={firstSentence(story.impact)} />
                <ThemedText style={styles.source}>{story.item.source.name}</ThemedText>
              </View>
              {story.item.imageUrl && <ArticleImage uri={story.item.imageUrl} variant="thumb" />}
            </TouchableOpacity>
          </SwipeToRemove>
        </View>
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
    marginTop: 14,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 3,
    paddingTop: 10,
    paddingBottom: 2,
  },
  bulb: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: AccentColor,
    alignItems: 'center',
    justifyContent: 'center',
  },
  key: {
    backgroundColor: AccentColor,
    color: OnAccent,
  },
  title: {
    fontFamily: HeadlineFont,
    fontSize: 21,
    lineHeight: 28,
    letterSpacing: -0.5,
  },
  row: {
    paddingVertical: 11,
  },
  story: {
    flexDirection: 'row',
    gap: 14,
  },
  words: {
    flex: 1,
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
    lineHeight: 22,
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
