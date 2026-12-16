import * as WebBrowser from 'expo-web-browser';
import { RefObject, useMemo } from 'react';
import { FlatList, Image, NativeScrollEvent, NativeSyntheticEvent, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { tapped } from '@/components/SwipeToRemove';
import { ThemedText } from '@/components/themed-text';
import { CROSSWORD, Game, GAMES, GAMES_HOME } from '@/constants/games';
import { AccentColor, Colors, Divider, HeadlineFont, OnAccent } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { crosswordSize, puzzleOfTheDay } from '@/utils/games';
import { logger } from '@/utils/logger';

type Row =
  | { type: 'heading'; key: string; title: string }
  | { type: 'feature'; key: string; game: Game; about: string }
  | { type: 'game'; key: string; game: Game }
  | { type: 'all'; key: string };

interface GamesPageProps {
  listRef: RefObject<FlatList<any> | null>;
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  bottomInset: number;
}

// In Safari's sheet, over the paper: the reader's NoodleGames sign-in and
// streaks come along, and Done brings them back.
const play = (url: string) => WebBrowser.openBrowserAsync(url).catch(error => logger.error('Cannot open game:', url, error));

const minutes = (game: Game) => `About ${game.minutes} min`;

// The paper's puzzle page: the NoodleGames crossword every day, another of
// the family as the Puzzle of the Day, and the rest.
export function GamesPage({ listRef, onScroll, bottomInset }: GamesPageProps) {
  const colors = Colors[useColorScheme() ?? 'light'];

  const rows = useMemo<Row[]>(() => {
    const now = new Date();
    const today = puzzleOfTheDay(now);
    return [
      { type: 'heading', key: 'crossword', title: "Today's Crossword" },
      { type: 'feature', key: 'quill', game: CROSSWORD, about: `${crosswordSize(now)} mini · ${minutes(CROSSWORD)}` },
      { type: 'heading', key: 'today', title: 'Puzzle of the Day' },
      { type: 'feature', key: `today-${today.id}`, game: today, about: minutes(today) },
      { type: 'heading', key: 'more', title: 'More Daily Games' },
      ...GAMES.filter(game => game.id !== today.id).map(game => ({ type: 'game' as const, key: game.id, game })),
      { type: 'all', key: 'all' },
    ];
  }, []);

  const renderRow = ({ item: row }: { item: Row }) => {
    switch (row.type) {
      case 'heading':
        return (
          <View style={[styles.heading, { borderTopColor: colors.text }]}>
            <ThemedText style={styles.headingTitle} accessibilityRole="header">
              {row.title}
            </ThemedText>
          </View>
        );
      case 'feature':
        return (
          <View style={styles.feature}>
            <View style={styles.top}>
              <Image source={row.game.icon} style={styles.bigIcon} accessibilityIgnoresInvertColors />
              <View style={styles.words}>
                <ThemedText style={styles.title}>{row.game.title}</ThemedText>
                <ThemedText style={styles.meta}>{row.about}</ThemedText>
              </View>
            </View>
            <ThemedText style={styles.description}>{row.game.description}</ThemedText>
            <TouchableOpacity style={styles.play} onPress={tapped(() => play(row.game.url))} accessibilityRole="link" accessibilityLabel={`Play ${row.game.title}`}>
              <Text style={styles.playText}>Play</Text>
            </TouchableOpacity>
          </View>
        );
      case 'game':
        return (
          <TouchableOpacity style={styles.row} onPress={tapped(() => play(row.game.url))} accessibilityRole="link" accessibilityLabel={`Play ${row.game.title}`} accessibilityHint={row.game.description}>
            <Image source={row.game.icon} style={styles.icon} accessibilityIgnoresInvertColors />
            <View style={styles.words}>
              <ThemedText style={styles.name}>{row.game.title}</ThemedText>
              <ThemedText style={styles.meta} numberOfLines={2}>
                {row.game.description}
              </ThemedText>
            </View>
          </TouchableOpacity>
        );
      case 'all':
        return (
          <TouchableOpacity style={styles.all} onPress={() => play(GAMES_HOME)} accessibilityRole="link">
            <ThemedText style={styles.allText}>All games at noodlegames.co</ThemedText>
            <ThemedText style={styles.credit}>New puzzles every day at midnight Eastern.</ThemedText>
          </TouchableOpacity>
        );
    }
  };

  return (
    <FlatList
      ref={listRef}
      testID="games-list"
      data={rows}
      keyExtractor={row => row.key}
      renderItem={renderRow}
      onScroll={onScroll}
      scrollEventThrottle={16}
      contentContainerStyle={{ paddingBottom: bottomInset + 24 }}
    />
  );
}

const styles = StyleSheet.create({
  heading: {
    borderTopWidth: 3,
    marginHorizontal: 16,
    marginTop: 22,
    paddingTop: 10,
    paddingBottom: 4,
  },
  headingTitle: {
    fontFamily: HeadlineFont,
    fontSize: 21,
    lineHeight: 28,
    letterSpacing: -0.5,
  },
  feature: {
    marginHorizontal: 16,
    paddingVertical: 12,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  bigIcon: {
    width: 64,
    height: 64,
    borderRadius: 14,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 10,
  },
  words: {
    flex: 1,
  },
  title: {
    fontFamily: HeadlineFont,
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.5,
  },
  name: {
    fontFamily: HeadlineFont,
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.3,
  },
  meta: {
    fontSize: 13,
    lineHeight: 18,
    opacity: 0.65,
    marginTop: 2,
  },
  description: {
    fontSize: 15,
    lineHeight: 21,
    marginTop: 10,
  },
  play: {
    alignSelf: 'flex-start',
    backgroundColor: AccentColor,
    borderRadius: 18,
    paddingHorizontal: 28,
    paddingVertical: 9,
    marginTop: 12,
  },
  playText: {
    color: OnAccent,
    fontSize: 16,
    fontWeight: '700',
  },
  row: {
    marginHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Divider,
  },
  all: {
    marginHorizontal: 16,
    paddingVertical: 16,
  },
  allText: {
    fontSize: 15,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  credit: {
    fontSize: 12,
    opacity: 0.6,
    marginTop: 4,
  },
});
