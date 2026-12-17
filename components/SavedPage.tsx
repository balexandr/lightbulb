import { RefObject, useMemo } from 'react';
import { FlatList, Linking, NativeScrollEvent, NativeSyntheticEvent, StyleSheet, TouchableOpacity, View } from 'react-native';

import { SaveButton } from '@/components/SaveButton';
import { tapped } from '@/components/SwipeToRemove';
import { ThemedText } from '@/components/themed-text';
import { Colors, Divider, HeadlineFont } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { savedStory, SavedItem } from '@/services/saved';
import { NewsItem } from '@/types/news';
import { logger } from '@/utils/logger';
import { formatRelativeTime } from '@/utils/relativeTime';

type Row = { type: 'heading'; key: string; title: string } | { type: 'item'; key: string; item: SavedItem } | { type: 'note'; key: string; text: string };

interface SavedPageProps {
  items: SavedItem[];
  onOpenArticle: (item: NewsItem) => void;
  listRef: RefObject<FlatList<any> | null>;
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  bottomInset: number;
}

const open = (url: string) => Linking.openURL(url).catch(error => logger.error('Cannot open URL:', url, error));

// What the reader saved for later: stories, then places. Only on this phone.
export function SavedPage({ items, onOpenArticle, listRef, onScroll, bottomInset }: SavedPageProps) {
  const colors = Colors[useColorScheme() ?? 'light'];

  const rows = useMemo<Row[]>(() => {
    if (!items.length) return [{ type: 'note', key: 'none', text: 'Nothing saved. Tap the bookmark on a story or a place to keep it here.' }];
    const out: Row[] = [];
    for (const [kind, title] of [['story', 'Stories'], ['place', 'Places']] as const) {
      const ofKind = items.filter(item => item.kind === kind);
      if (!ofKind.length) continue;
      out.push({ type: 'heading', key: kind, title });
      ofKind.forEach(item => out.push({ type: 'item', key: item.url, item }));
    }
    return out;
  }, [items]);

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
      case 'item': {
        const { item } = row;
        const meta = [item.detail, item.kind === 'story' ? formatRelativeTime(new Date(item.publishedAt ?? item.savedAt)) : null].filter(Boolean).join(' · ');
        return (
          <View style={styles.row}>
            <TouchableOpacity
              style={styles.words}
              onPress={tapped(() => (item.kind === 'story' ? onOpenArticle(savedStory(item)) : open(item.url)))}
              accessibilityRole="link"
            >
              <ThemedText style={styles.name} numberOfLines={3}>
                {item.title}
              </ThemedText>
              {meta ? <ThemedText style={styles.meta}>{meta}</ThemedText> : null}
            </TouchableOpacity>
            <SaveButton item={item} isSaved />
          </View>
        );
      }
      case 'note':
        return <ThemedText style={styles.note}>{row.text}</ThemedText>;
    }
  };

  return (
    <FlatList
      ref={listRef}
      testID="saved-list"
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
  row: {
    marginHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Divider,
  },
  words: {
    flex: 1,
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
    marginTop: 3,
  },
  note: {
    marginHorizontal: 16,
    marginTop: 22,
    fontSize: 15,
    lineHeight: 21,
    opacity: 0.65,
  },
});
