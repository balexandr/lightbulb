import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { RefObject, useMemo, useState } from 'react';
import { FlatList, Linking, ScrollView, NativeScrollEvent, NativeSyntheticEvent, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { ArticleImage } from '@/components/ArticleImage';
import { BulbLoader } from '@/components/BulbLoader';
import { tapped } from '@/components/SwipeToRemove';
import { ThemedText } from '@/components/themed-text';
import { AccentColor, Colors, Divider, HeadlineFont, OnAccent } from '@/constants/theme';
import { FoodState } from '@/hooks/use-food';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Nearby } from '@/hooks/use-nearby';
import { NewsItem } from '@/types/news';
import { awardLabel, bookingFor, directionsTo, FoodKind, FoodStory, foodStoryItem, matchesFilter, MichelinPick, PICK_FILTERS, PickFilter, pickTags, planAhead } from '@/utils/food';
import { byDistance, milesBetween, walkOrMiles } from '@/utils/distance';
import { formatRelativeTime } from '@/utils/relativeTime';
import { logger } from '@/utils/logger';
import { SaveButton } from '@/components/SaveButton';
import { useSaved } from '@/hooks/use-saved';

const PICKS_SHORT = 8;

// The page's sections, in order, and how many of each.
const SECTIONS: { kind: FoodKind; title: string; max: number }[] = [
  { kind: 'opened', title: 'Just Opened', max: 6 },
  { kind: 'opening', title: 'Coming Soon', max: 4 },
  { kind: 'closing', title: 'Closing', max: 4 },
  { kind: 'guide', title: 'Guides', max: 6 },
  { kind: 'news', title: 'More Food News', max: 4 },
];

type Row =
  | { type: 'heading'; key: string; title: string; nearest?: boolean }
  | { type: 'story'; key: string; story: FoodStory }
  | { type: 'filters'; key: string; filters: PickFilter[] }
  | { type: 'pick'; key: string; pick: MichelinPick }
  | { type: 'more'; key: string; count: number }
  | { type: 'credit'; key: string; text: string };

interface FoodPageProps {
  state: FoodState;
  cityName: string;
  nearby: Nearby;
  // It's patio weather: the temperature now. Null when it isn't.
  patio: number | null;
  onOpenArticle: (item: NewsItem) => void;
  listRef: RefObject<FlatList<any> | null>;
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  bottomInset: number;
}

const open = (url: string) => Linking.openURL(url).catch(error => logger.error('Cannot open URL:', url, error));

export function FoodPage({ state, cityName, nearby, patio, onOpenArticle, listRef, onScroll, bottomInset }: FoodPageProps) {
  const colors = Colors[useColorScheme() ?? 'light'];
  const savedItems = useSaved();
  const [allPicks, setAllPicks] = useState(false);
  const [filter, setFilter] = useState<PickFilter | null>(null);

  const rows = useMemo<Row[]>(() => {
    if (state.status !== 'ready') return [];
    const { picks, stories } = state.listings;
    const out: Row[] = [];
    const section = (kind: FoodKind) => {
      const { title, max } = SECTIONS.find(entry => entry.kind === kind)!;
      const these = stories.filter(story => story.kind === kind).slice(0, max);
      if (!these.length) return;
      out.push({ type: 'heading', key: kind, title });
      these.forEach(story => out.push({ type: 'story', key: `${kind}-${story.url}`, story }));
    };

    section('opened');
    if (picks.length) {
      // Only the filters this city has any of.
      const filters = PICK_FILTERS.map(({ id }) => id).filter(id => picks.some(pick => matchesFilter(pick, id)));
      const chosen = filter && filters.includes(filter) ? picks.filter(pick => matchesFilter(pick, filter)) : picks;
      const ordered = nearby.here ? byDistance(chosen, nearby.here) : chosen;
      const shown = allPicks ? ordered : ordered.slice(0, PICKS_SHORT);
      out.push({ type: 'heading', key: 'picks', title: "Critics' Picks", nearest: true });
      if (filters.length) out.push({ type: 'filters', key: 'picks-filters', filters });
      shown.forEach(pick => out.push({ type: 'pick', key: `pick-${pick.guide}`, pick }));
      if (ordered.length > shown.length) out.push({ type: 'more', key: 'picks-more', count: ordered.length - shown.length });
      out.push({ type: 'credit', key: 'picks-credit', text: 'Stars and Bib Gourmands from the MICHELIN Guide. Bib Gourmand means good cooking at a good price.' });
    }
    section('opening');
    section('closing');
    section('guide');
    section('news');
    return out;
  }, [state, allPicks, filter, nearby.here]);

  const renderRow = ({ item: row }: { item: Row }) => {
    switch (row.type) {
      case 'heading':
        return (
          <View style={[styles.heading, { borderTopColor: colors.text }]}>
            <ThemedText style={styles.headingTitle} accessibilityRole="header">
              {row.title}
            </ThemedText>
            {row.nearest && (
              <TouchableOpacity
                style={[styles.toggle, nearby.on ? styles.primary : { borderColor: colors.text }]}
                onPress={nearby.toggle}
                accessibilityRole="switch"
                accessibilityState={{ checked: nearby.on }}
                accessibilityLabel="Nearest first"
                accessibilityHint={nearby.denied ? 'Location is off for Lightbulb. Opens Settings.' : 'Puts the closest first, using your location on this phone'}>
                <MaterialCommunityIcons name="near-me" size={14} color={nearby.on ? OnAccent : colors.text} />
                <Text style={[styles.buttonText, styles.toggleText, { color: nearby.on ? OnAccent : colors.text }]} numberOfLines={1}>
                  {nearby.on && nearby.neighborhood ? `Near ${nearby.neighborhood}` : 'Nearest'}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        );
      case 'story': {
        const { story } = row;
        return (
          <TouchableOpacity style={styles.row} onPress={tapped(() => onOpenArticle(foodStoryItem(story)))} accessibilityRole="link">
            <View style={styles.words}>
              <ThemedText style={styles.name} numberOfLines={3}>
                {story.title}
              </ThemedText>
              <ThemedText style={styles.meta}>
                {story.outlet} · {formatRelativeTime(new Date(story.publishedAt))}
              </ThemedText>
            </View>
            {story.image && <ArticleImage uri={story.image} variant="thumb" />}
          </TouchableOpacity>
        );
      }
      case 'filters':
        return (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
            {row.filters.map(id => {
              const on = filter === id;
              const label = PICK_FILTERS.find(entry => entry.id === id)!.label;
              const sunny = id === 'patio' && patio != null;
              return (
                <TouchableOpacity
                  key={id}
                  style={[styles.toggle, on ? styles.primary : { borderColor: colors.text }]}
                  onPress={() => setFilter(on ? null : id)}
                  accessibilityRole="togglebutton"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={sunny ? `${label}, it's ${patio} degrees and dry` : label}>
                  {sunny && <MaterialCommunityIcons name="weather-sunny" size={14} color={on ? OnAccent : colors.text} />}
                  <Text style={[styles.buttonText, { color: on ? OnAccent : colors.text }]}>{sunny ? `${label} · ${patio}°` : label}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        );
      case 'pick': {
        const { pick } = row;
        const booking = bookingFor(pick, cityName);
        const away = nearby.here && pick.lat != null && pick.lng != null ? walkOrMiles(milesBetween(nearby.here, { lat: pick.lat, lng: pick.lng })) : undefined;
        const about = [away, pick.cuisine, pick.price].filter(Boolean).join(' · ');
        const tags = pickTags(pick).join(' · ');
        const plan = planAhead(pick);
        return (
          <View style={styles.pick}>
            <TouchableOpacity onPress={tapped(() => open(pick.guide))} accessibilityRole="link" accessibilityHint="Opens it in the MICHELIN Guide">
              <View style={styles.pickTop}>
                <ThemedText style={[styles.name, styles.words]}>{pick.name}</ThemedText>
                <View style={styles.award} accessibilityLabel={pick.award === 'Bib Gourmand' ? 'Bib Gourmand' : `${pick.award[0]} MICHELIN ${pick.award[0] === '1' ? 'star' : 'stars'}`}>
                  <Text style={styles.awardText}>{awardLabel(pick.award)}</Text>
                </View>
              </View>
              {about ? <ThemedText style={styles.meta}>{about}</ThemedText> : null}
              {tags ? <ThemedText style={styles.tags}>{tags}</ThemedText> : null}
              <ThemedText style={styles.meta} numberOfLines={1}>
                {pick.address}
              </ThemedText>
              {plan && (
                <Text style={[styles.plan, { color: colors.accent, backgroundColor: colors.accentSoft }]} numberOfLines={2}>
                  {plan}
                </Text>
              )}
            </TouchableOpacity>
            <View style={styles.buttons}>
              {booking && (
                <TouchableOpacity style={[styles.button, styles.primary]} onPress={tapped(() => open(booking.url))} accessibilityRole="link">
                  <Text style={styles.primaryText}>{booking.label}</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={[styles.button, { borderColor: colors.text }]} onPress={tapped(() => open(directionsTo(pick)))} accessibilityRole="link" accessibilityLabel={`Directions to ${pick.name}`}>
                <ThemedText style={styles.buttonText}>Directions</ThemedText>
              </TouchableOpacity>
              {pick.website && (
                <TouchableOpacity style={[styles.button, { borderColor: colors.text }]} onPress={tapped(() => open(pick.website!))} accessibilityRole="link" accessibilityLabel={`${pick.name} website`}>
                  <ThemedText style={styles.buttonText}>Website</ThemedText>
                </TouchableOpacity>
              )}
              <SaveButton item={{ url: pick.guide, kind: 'place', title: pick.name, detail: [pick.cuisine, pick.price].filter(Boolean).join(' · ') || undefined }} isSaved={savedItems.isSaved(pick.guide)} />
            </View>
          </View>
        );
      }
      case 'more':
        return (
          <TouchableOpacity style={styles.more} onPress={() => setAllPicks(true)} accessibilityRole="button">
            <ThemedText style={styles.moreText}>Show {row.count} more</ThemedText>
          </TouchableOpacity>
        );
      case 'credit':
        return <ThemedText style={styles.credit}>{row.text}</ThemedText>;
    }
  };

  return (
    <FlatList
      ref={listRef}
      testID="food-list"
      data={rows}
      keyExtractor={row => row.key}
      renderItem={renderRow}
      extraData={{ nearby, patio, filter, savedItems }}
      onScroll={onScroll}
      scrollEventThrottle={16}
      contentContainerStyle={{ paddingBottom: bottomInset + 24 }}
      ListEmptyComponent={
        <View style={styles.empty}>
          {state.status === 'loading' ? (
            <BulbLoader />
          ) : (
            <ThemedText style={styles.emptyText}>
              {state.status === 'failed' ? "Couldn't load Food & Drink. Check your connection." : `No food news from ${cityName} yet.`}
            </ThemedText>
          )}
        </View>
      }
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headingTitle: {
    fontFamily: HeadlineFont,
    fontSize: 21,
    lineHeight: 28,
    letterSpacing: -0.5,
  },
  toggleText: {
    maxWidth: 150,
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  filters: {
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 4,
  },
  tags: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    marginTop: 3,
  },
  plan: {
    alignSelf: 'flex-start',
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 3,
    marginTop: 6,
    overflow: 'hidden',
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
  pick: {
    marginHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Divider,
  },
  pickTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  award: {
    backgroundColor: AccentColor,
    borderRadius: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 2,
  },
  awardText: {
    color: OnAccent,
    fontSize: 12,
    fontWeight: '700',
  },
  buttons: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  button: {
    borderRadius: 15,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  primary: {
    backgroundColor: AccentColor,
  },
  primaryText: {
    color: OnAccent,
    fontSize: 13,
    fontWeight: '700',
  },
  buttonText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  more: {
    marginHorizontal: 16,
    paddingVertical: 12,
  },
  moreText: {
    fontSize: 14,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  credit: {
    marginHorizontal: 16,
    marginTop: 8,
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
