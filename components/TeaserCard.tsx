import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Linking, Platform, StyleSheet, TouchableOpacity, View } from 'react-native';

import { tapped } from '@/components/SwipeToRemove';
import { ThemedText } from '@/components/themed-text';
import { SectionId } from '@/constants/sections';
import { Colors, Divider, HeadlineFont } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { NewsItem } from '@/types/news';
import { logger } from '@/utils/logger';
import { Teaser, TeaserItem } from '@/utils/teaser';

export const TURN_MS = 4500;
// Rows don't all turn at once.
const STAGGER_MS = 1500;
const FADE_MS = 220;

const PAGE_NAMES: Partial<Record<SectionId, string>> = { 'going-out': 'Going Out', food: 'Food & Drink', sports: 'Sports' };

interface TeaserCardProps {
  cityName: string;
  teasers: Teaser[];
  onOpen: (section: SectionId) => void;
  onOpenArticle: (item: NewsItem) => void;
}

type Opener = Pick<TeaserCardProps, 'onOpen' | 'onOpenArticle'>;

// The thing shown, where there is one; otherwise its page.
function openItem(item: TeaserItem, section: SectionId, { onOpen, onOpenArticle }: Opener) {
  if (item.article) onOpenArticle(item.article);
  else if (item.link) Linking.openURL(item.link).catch(error => logger.error('Cannot open URL:', item.link, error));
  else onOpen(section);
}

const hintFor = (item: TeaserItem, section: SectionId) =>
  item.article ? 'Opens the story' : item.link ? 'Opens its page' : `Opens ${PAGE_NAMES[section] ?? 'the page'}`;

// Holds still for Reduce Motion and for VoiceOver, which reads the first.
function useStill(): boolean {
  const [motion, setMotion] = useState(false);
  const [reader, setReader] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setMotion).catch(() => {});
    // The web's answer is always yes, so only the phone's is asked.
    if (Platform.OS !== 'web') AccessibilityInfo.isScreenReaderEnabled().then(setReader).catch(() => {});
    const a = AccessibilityInfo.addEventListener('reduceMotionChanged', setMotion);
    const b = AccessibilityInfo.addEventListener('screenReaderChanged', setReader);
    return () => {
      a?.remove();
      b?.remove();
    };
  }, []);
  return motion || reader;
}

function TeaserRow({ teaser, delay, still, divided, opener }: { teaser: Teaser; delay: number; still: boolean; divided: boolean; opener: Opener }) {
  const colors = Colors[useColorScheme() ?? 'light'];
  const [index, setIndex] = useState(0);
  const [previous, setPrevious] = useState<number | null>(null);
  // Each item's height, so the row is as tall as its tallest and no taller.
  const [heights, setHeights] = useState<Record<number, number>>({});
  const fade = useRef(new Animated.Value(1)).current;
  const count = teaser.items.length;

  useEffect(() => {
    setIndex(0);
    setPrevious(null);
    if (still || count < 2) return;
    let timer: ReturnType<typeof setTimeout>;
    let at = 0;
    const turn = () => {
      // A crossfade: the old words leave as the new come, never a blank row.
      setPrevious(at);
      at = (at + 1) % count;
      setIndex(at);
      fade.setValue(0);
      Animated.timing(fade, { toValue: 1, duration: FADE_MS, useNativeDriver: true }).start(() => setPrevious(null));
      timer = setTimeout(turn, TURN_MS);
    };
    timer = setTimeout(turn, TURN_MS + delay);
    return () => {
      clearTimeout(timer);
      fade.stopAnimation();
      fade.setValue(1);
    };
  }, [still, count, delay, fade]);

  const shown = index % count;
  const item = teaser.items[shown];
  const tallest = Math.max(0, ...Object.values(heights));
  const words = (entry: TeaserItem) => (
    <>
      <ThemedText style={styles.label}>{entry.label}</ThemedText>
      <ThemedText style={styles.text} numberOfLines={2}>
        {entry.text}
      </ThemedText>
    </>
  );
  return (
    <TouchableOpacity
      style={[styles.row, divided && styles.divided]}
      onPress={tapped(() => openItem(item, teaser.section, opener))}
      accessibilityRole={item.article || item.link ? 'link' : 'button'}
      accessibilityLabel={`${item.label}: ${item.text}`}
      accessibilityHint={hintFor(item, teaser.section)}
    >
      <View style={[styles.words, { minHeight: tallest }]}>
        {/* Unseen copies, to measure each item's height. */}
        {count > 1 &&
          teaser.items.map((entry, i) => (
            <View
              key={i}
              style={styles.measure}
              pointerEvents="none"
              importantForAccessibility="no-hide-descendants"
              accessibilityElementsHidden
              onLayout={({ nativeEvent }) => {
                const height = nativeEvent.layout.height;
                setHeights(known => (known[i] === height ? known : { ...known, [i]: height }));
              }}
            >
              {words(entry)}
            </View>
          ))}
        {previous != null && previous !== shown && (
          <Animated.View style={[styles.layer, { opacity: fade.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            {words(teaser.items[previous % count])}
          </Animated.View>
        )}
        <Animated.View style={{ opacity: fade }}>{words(item)}</Animated.View>
      </View>
      {count > 1 && !still && (
        <View style={styles.dots} importantForAccessibility="no-hide-descendants">
          {teaser.items.map((_, i) => (
            <View key={i} style={[styles.dot, { backgroundColor: colors.text, opacity: i === shown ? 0.7 : 0.18 }]} />
          ))}
        </View>
      )}
      <MaterialIcons name="chevron-right" size={22} color={colors.icon} />
    </TouchableOpacity>
  );
}

// In place of "What affects you today" when there's none: a row from each
// of the city's other pages, each turning through a few of its top things.
export function TeaserCard({ cityName, teasers, onOpen, onOpenArticle }: TeaserCardProps) {
  const colors = Colors[useColorScheme() ?? 'light'];
  const still = useStill();
  if (!teasers.length) return null;
  return (
    <View style={styles.card}>
      <View style={[styles.heading, { borderTopColor: colors.text }]}>
        <ThemedText style={styles.title} accessibilityRole="header">
          Around {cityName}
        </ThemedText>
      </View>
      {teasers.map((teaser, i) => (
        <TeaserRow key={teaser.section} teaser={teaser} delay={i * STAGGER_MS} still={still} divided={i > 0} opener={{ onOpen, onOpenArticle }} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginTop: 14,
  },
  heading: {
    borderTopWidth: 3,
    paddingTop: 10,
    paddingBottom: 2,
  },
  title: {
    fontFamily: HeadlineFont,
    fontSize: 21,
    lineHeight: 28,
    letterSpacing: -0.5,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
  },
  divided: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Divider,
  },
  words: {
    flex: 1,
    justifyContent: 'center',
  },
  // Takes no room and isn't seen: only measured.
  measure: {
    position: 'absolute',
    left: 0,
    right: 0,
    opacity: 0,
  },
  layer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    justifyContent: 'center',
  },
  label: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    opacity: 0.6,
  },
  text: {
    fontFamily: HeadlineFont,
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.3,
    marginTop: 2,
  },
  dots: {
    gap: 4,
  },
  dot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
});
