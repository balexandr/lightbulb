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
  const fade = useRef(new Animated.Value(1)).current;
  const count = teaser.items.length;

  useEffect(() => {
    setIndex(0);
    if (still || count < 2) return;
    let timer: ReturnType<typeof setTimeout>;
    const turn = () => {
      Animated.timing(fade, { toValue: 0, duration: FADE_MS, useNativeDriver: true }).start(() => {
        setIndex(i => (i + 1) % count);
        Animated.timing(fade, { toValue: 1, duration: FADE_MS, useNativeDriver: true }).start();
      });
      timer = setTimeout(turn, TURN_MS);
    };
    timer = setTimeout(turn, TURN_MS + delay);
    return () => {
      clearTimeout(timer);
      fade.stopAnimation();
      fade.setValue(1);
    };
  }, [still, count, delay, fade]);

  const item = teaser.items[index % count];
  return (
    <TouchableOpacity
      style={[styles.row, divided && styles.divided]}
      onPress={tapped(() => openItem(item, teaser.section, opener))}
      accessibilityRole={item.article || item.link ? 'link' : 'button'}
      accessibilityLabel={`${item.label}: ${item.text}`}
      accessibilityHint={hintFor(item, teaser.section)}
    >
      <Animated.View style={[styles.words, { opacity: fade }]}>
        <ThemedText style={styles.label}>{item.label}</ThemedText>
        <ThemedText style={styles.text} numberOfLines={2}>
          {item.text}
        </ThemedText>
      </Animated.View>
      {count > 1 && !still && (
        <View style={styles.dots} importantForAccessibility="no-hide-descendants">
          {teaser.items.map((_, i) => (
            <View key={i} style={[styles.dot, { backgroundColor: colors.text, opacity: i === index % count ? 0.7 : 0.18 }]} />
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
  // Room for two lines always, so a row doesn't jump as it turns.
  words: {
    flex: 1,
    minHeight: 62,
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
