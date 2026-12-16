import { RefObject, useMemo } from 'react';
import { FlatList, Linking, NativeScrollEvent, NativeSyntheticEvent, StyleSheet, TouchableOpacity, View } from 'react-native';

import { ArticleImage } from '@/components/ArticleImage';
import { IlluminateButton } from '@/components/IlluminateButton';
import { tapped } from '@/components/SwipeToRemove';
import { ThemedText } from '@/components/themed-text';
import { Colors, Divider, HeadlineFont } from '@/constants/theme';
import { FoodState } from '@/hooks/use-food';
import { GoingOutState } from '@/hooks/use-going-out';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { HomeSpot } from '@/services/homeSpot';
import { NewsItem } from '@/types/news';
import { canIlluminate } from '@/utils/canIlluminate';
import { byDistance, milesBetween, walkOrMiles } from '@/utils/distance';
import { awardLabel, foodStoryItem, MichelinPick } from '@/utils/food';
import { QuizzoNight, WEEKDAYS } from '@/utils/goingOut';
import { logger } from '@/utils/logger';
import { names, nextDoor } from '@/utils/neighborhoods';
import { formatRelativeTime } from '@/utils/relativeTime';

const OWN_MAX = 10;
const NEXT_DOOR_MAX = 6;
const PICKS_MAX = 4;
const QUIZZO_MAX = 8;

type Row =
  | { type: 'heading'; key: string; title: string }
  | { type: 'story'; key: string; item: NewsItem; place?: string }
  | { type: 'pick'; key: string; pick: MichelinPick; away: string }
  | { type: 'quizzo'; key: string; night: QuizzoNight; tonight: boolean }
  | { type: 'note'; key: string; text: string };

interface NeighborhoodPageProps {
  home: HomeSpot;
  news: NewsItem[];
  food: FoodState;
  goingOut: GoingOutState;
  onOpenArticle: (item: NewsItem) => void;
  // The same Illuminate as the front page: about the city, never the
  // neighborhood, which stays on the phone.
  onIlluminate: (item: NewsItem) => void;
  // Other outlets' takes on a story, which can give Illuminate enough to go on.
  related: Map<string, NewsItem[]>;
  listRef: RefObject<FlatList<any> | null>;
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  bottomInset: number;
}

const open = (url: string) => Linking.openURL(url).catch(error => logger.error('Cannot open URL:', url, error));
const about = (item: NewsItem, place: string) => names(item.title, place) || names(item.description, place);

// The reader's own neighborhood: the local news that names it or the ones
// next door, the closest Critics' Picks, and quizzo nearby. All from what
// the other pages already have.
export function NeighborhoodPage({ home, news, food, goingOut, onOpenArticle, onIlluminate, related, listRef, onScroll, bottomInset }: NeighborhoodPageProps) {
  const colors = Colors[useColorScheme() ?? 'light'];

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    const around = nextDoor(home.region, home).map(place => place.name);
    const foodStories = food.status === 'ready' ? food.listings.stories.map(foodStoryItem) : [];
    const stories = [...news, ...foodStories.filter(story => !news.some(item => item.url === story.url))];

    const own = stories.filter(item => about(item, home.name)).slice(0, OWN_MAX);
    out.push({ type: 'heading', key: 'own', title: `In ${home.name}` });
    if (own.length) own.forEach(item => out.push({ type: 'story', key: `own-${item.id}`, item }));
    else out.push({ type: 'note', key: 'own-none', text: `Nothing about ${home.name} in the local news right now. Stories that name it show up here.` });

    const shown = new Set(own.map(item => item.id));
    const nearby = stories
      .filter(item => !shown.has(item.id))
      .flatMap(item => {
        const place = around.find(name => about(item, name));
        return place ? [{ item, place }] : [];
      })
      .slice(0, NEXT_DOOR_MAX);
    if (nearby.length) {
      out.push({ type: 'heading', key: 'next-door', title: 'Next Door' });
      nearby.forEach(({ item, place }) => out.push({ type: 'story', key: `near-${item.id}`, item, place }));
    }

    if (food.status === 'ready') {
      const picks = byDistance(
        food.listings.picks.filter(pick => pick.lat != null && pick.lng != null),
        home
      ).slice(0, PICKS_MAX);
      if (picks.length) {
        out.push({ type: 'heading', key: 'picks', title: "Closest Critics' Picks" });
        picks.forEach(pick => out.push({ type: 'pick', key: `pick-${pick.guide}`, pick, away: walkOrMiles(milesBetween(home, { lat: pick.lat!, lng: pick.lng! })) }));
      }
    }

    if (goingOut.status === 'ready') {
      const places = [home.name, ...around].map(name => name.toLowerCase());
      const today = new Date().getDay();
      // Tonight's first, then the rest of the week in order.
      const soon = (night: QuizzoNight) => (WEEKDAYS.indexOf(night.day) - today + 7) % 7;
      const quizzo = (goingOut.listings.quizzo ?? []).filter(night => night.neighborhood && places.includes(night.neighborhood.toLowerCase())).sort((a, b) => soon(a) - soon(b)).slice(0, QUIZZO_MAX);
      if (quizzo.length) {
        out.push({ type: 'heading', key: 'quizzo', title: 'Quizzo Nearby' });
        quizzo.forEach((night, i) => out.push({ type: 'quizzo', key: `quizzo-${i}-${night.bar}`, night, tonight: soon(night) === 0 }));
      }
    }
    return out;
  }, [home, news, food, goingOut]);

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
      case 'story':
        return (
          <View style={styles.story}>
            <TouchableOpacity style={styles.storyTop} onPress={tapped(() => onOpenArticle(row.item))} accessibilityRole="link">
              <View style={styles.words}>
                {row.place && <ThemedText style={styles.label}>{row.place}</ThemedText>}
                <ThemedText style={styles.name} numberOfLines={3}>
                  {row.item.title}
                </ThemedText>
              </View>
              {row.item.imageUrl && <ArticleImage uri={row.item.imageUrl} variant="thumb" />}
            </TouchableOpacity>
            <View style={styles.storyBottom}>
              <ThemedText style={[styles.meta, styles.words]} numberOfLines={1}>
                {row.item.source.name} · {formatRelativeTime(row.item.publishedAt)}
              </ThemedText>
              {canIlluminate(row.item, related.get(row.item.id)) && <IlluminateButton onPress={tapped(() => onIlluminate(row.item))} />}
            </View>
          </View>
        );
      case 'pick':
        return (
          <TouchableOpacity style={styles.row} onPress={tapped(() => open(row.pick.guide))} accessibilityRole="link" accessibilityHint="Opens it in the MICHELIN Guide">
            <View style={styles.words}>
              <ThemedText style={styles.name}>
                {row.pick.name} · {awardLabel(row.pick.award)}
              </ThemedText>
              <ThemedText style={styles.meta}>{[row.away, row.pick.cuisine, row.pick.price].filter(Boolean).join(' · ')}</ThemedText>
            </View>
          </TouchableOpacity>
        );
      case 'quizzo': {
        const { night } = row;
        return (
          <View style={styles.row}>
            <View style={styles.words}>
              <ThemedText style={styles.name}>{night.bar}</ThemedText>
              <ThemedText style={styles.meta}>{[row.tonight ? 'Tonight' : night.day, night.time, night.weeks, night.neighborhood].filter(Boolean).join(' · ')}</ThemedText>
            </View>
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
      testID="neighborhood-list"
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
    gap: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Divider,
  },
  words: {
    flex: 1,
  },
  story: {
    marginHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Divider,
  },
  storyTop: {
    flexDirection: 'row',
    gap: 14,
  },
  storyBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
  },
  label: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    opacity: 0.6,
    marginBottom: 2,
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
    marginTop: 10,
    fontSize: 14,
    lineHeight: 20,
    opacity: 0.65,
  },
});
