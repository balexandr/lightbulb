import * as WebBrowser from 'expo-web-browser';
import { RefObject, useEffect, useMemo, useState } from 'react';
import { FlatList, Image, NativeScrollEvent, NativeSyntheticEvent, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { tapped } from '@/components/SwipeToRemove';
import { ThemedText } from '@/components/themed-text';
import { CROSSWORD, Game, GAMES, GAMES_HOME } from '@/constants/games';
import { AccentColor, Colors, Divider, HeadlineFont, OnAccent } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { QuillResult, quillResult } from '@/services/quillResult';
import { crosswordSize, puzzleOfTheDay, quillStanding } from '@/utils/games';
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

// Quill sends the reader's result back when it was opened from here.
const QUILL_FROM_HERE = `${CROSSWORD.url}/?from=lightbulb`;

const share = (result: QuillResult) =>
  Share.share({ message: `${result.text}\n${CROSSWORD.url}` }).catch(error => logger.error('Cannot share Quill result:', error));

const minutes = (game: Game) => `About ${game.minutes} min`;

// The paper's puzzle page: the NoodleGames crossword every day, another of
// the family as the Puzzle of the Day, and the rest.
export function GamesPage({ listRef, onScroll, bottomInset }: GamesPageProps) {
  const colors = Colors[useColorScheme() ?? 'light'];
  const [quill, setQuill] = useState<QuillResult | null>(null);

  useEffect(() => {
    let current = true;
    quillResult.get().then(saved => current && setQuill(before => before ?? saved));
    const unsubscribe = quillResult.subscribe(setQuill);
    return () => {
      current = false;
      unsubscribe();
    };
  }, []);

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
      case 'feature': {
        const isQuill = row.game.id === CROSSWORD.id;
        const standing = isQuill ? quillStanding(quill) : ({ kind: 'none' } as const);
        return (
          <View style={styles.feature}>
            <View style={styles.top}>
              <Image source={row.game.icon} style={styles.bigIcon} accessibilityIgnoresInvertColors />
              <View style={styles.words}>
                <ThemedText style={styles.title}>{row.game.title}</ThemedText>
                <ThemedText style={styles.meta}>{row.about}</ThemedText>
              </View>
            </View>
            {standing.kind === 'done' ? (
              <View style={[styles.result, { borderColor: Divider }]} accessible accessibilityLabel={`Today's result. Streak ${standing.result.streak} days, best ${standing.result.best}.`}>
                <ThemedText style={styles.resultText}>{standing.result.text}</ThemedText>
                <ThemedText style={styles.meta}>
                  Streak {standing.result.streak} · Best {standing.result.best}
                </ThemedText>
              </View>
            ) : (
              <ThemedText style={styles.description}>{row.game.description}</ThemedText>
            )}
            {standing.kind === 'streak' && <ThemedText style={styles.streak}>Keep your {standing.days}-day streak going</ThemedText>}
            <View style={styles.buttons}>
              {standing.kind === 'done' ? (
                <TouchableOpacity style={styles.play} onPress={tapped(() => share(standing.result))} accessibilityRole="button" accessibilityLabel="Share your Quill result">
                  <Text style={styles.playText}>Share</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity style={styles.play} onPress={tapped(() => play(isQuill ? QUILL_FROM_HERE : row.game.url))} accessibilityRole="link" accessibilityLabel={`Play ${row.game.title}`}>
                  <Text style={styles.playText}>Play</Text>
                </TouchableOpacity>
              )}
              {standing.kind === 'done' && (
                <TouchableOpacity style={styles.again} onPress={tapped(() => play(QUILL_FROM_HERE))} accessibilityRole="link" accessibilityLabel="Open Quill">
                  <ThemedText style={styles.againText}>Open Quill</ThemedText>
                </TouchableOpacity>
              )}
            </View>
          </View>
        );
      }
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
      extraData={quill}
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
  buttons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
  },
  result: {
    marginTop: 12,
    padding: 12,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  resultText: {
    fontSize: 15,
    lineHeight: 21,
  },
  streak: {
    color: AccentColor,
    fontSize: 14,
    fontWeight: '600',
    marginTop: 8,
  },
  again: {
    marginTop: 12,
    paddingVertical: 9,
  },
  againText: {
    fontSize: 15,
    fontWeight: '600',
    textDecorationLine: 'underline',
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
