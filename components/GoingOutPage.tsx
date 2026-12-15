import { Image } from 'expo-image';
import { RefObject, useMemo, useState } from 'react';
import { FlatList, Linking, NativeScrollEvent, NativeSyntheticEvent, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { ArticleImage } from '@/components/ArticleImage';
import { BulbLoader } from '@/components/BulbLoader';
import { tapped } from '@/components/SwipeToRemove';
import { ThemedText } from '@/components/themed-text';
import { AccentColor, Colors, Divider, HeadlineFont, OnAccent } from '@/constants/theme';
import { GoingOutState } from '@/hooks/use-going-out';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { NewsItem } from '@/types/news';
import { clockTime, EventPick, EventSource, LocalEvent, nextQuizzoDay, QUIZZO_SHEET_URL, QuizzoNight, quizzoOn, whichWeeks, WEEKDAYS } from '@/utils/goingOut';
import { logger } from '@/utils/logger';

// A night's quizzo can run long; this many, then "Show all".
const QUIZZO_SHORT = 6;
const ROUNDUPS_MAX = 8;

const SEATGEEK_HOME = 'https://seatgeek.com';
const SEATGEEK_LOGO = require('@/assets/images/seatgeek-logo.svg');
const SEATGEEK_LOGO_WHITE = require('@/assets/images/seatgeek-logo-white.svg');

const OPENS: Record<EventSource, string> = {
  ticketmaster: 'Opens tickets on Ticketmaster',
  seatgeek: 'Opens tickets on SeatGeek',
  club: "Opens the club's page for tickets",
};

// A paper's events story, as the page's other stories are.
const asStory = (pick: EventPick): NewsItem => ({
  id: pick.url,
  title: pick.title,
  url: pick.url,
  source: { name: pick.outlet, type: 'rss' },
  publishedAt: new Date(pick.publishedAt),
  ...(pick.image ? { imageUrl: pick.image } : {}),
});

type Row =
  | { type: 'heading'; key: string; title: string; note?: string }
  | { type: 'day'; key: string; label: string }
  | { type: 'event'; key: string; event: LocalEvent }
  | { type: 'quizzo'; key: string; night: QuizzoNight }
  | { type: 'more'; key: string; count: number }
  | { type: 'credit'; key: string; text: string; link?: { label: string; url: string } }
  | { type: 'seatgeek'; key: string }
  | { type: 'story'; key: string; item: NewsItem };

interface GoingOutPageProps {
  state: GoingOutState;
  cityName: string;
  // The local papers' own what's-on stories.
  roundups: NewsItem[];
  onOpenArticle: (item: NewsItem) => void;
  listRef: RefObject<FlatList<any> | null>;
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  bottomInset: number;
  now?: Date;
}

const ymd = (date: Date) => date.toLocaleDateString('en-CA');

// "Tonight", "Tomorrow", or "Saturday, Dec 19".
export function dayLabel(date: string, now: Date): string {
  const today = ymd(now);
  const tomorrow = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  if (date === today) return 'Tonight';
  if (date === tomorrow) return 'Tomorrow';
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
}

const open = (url: string) => Linking.openURL(url).catch(error => logger.error('Cannot open URL:', url, error));

export function GoingOutPage({ state, cityName, roundups, onOpenArticle, listRef, onScroll, bottomInset, now = new Date() }: GoingOutPageProps) {
  const scheme = useColorScheme() ?? 'light';
  const colors = Colors[scheme];
  const [allQuizzo, setAllQuizzo] = useState(false);

  const rows = useMemo<Row[]>(() => {
    if (state.status !== 'ready') return [];
    const out: Row[] = [];
    const { events, quizzo, picks, clubs } = state.listings;

    if (quizzo?.length) {
      const today = WEEKDAYS[now.getDay()];
      const day = nextQuizzoDay(quizzo, today);
      if (day) {
        const nights = quizzoOn(quizzo, day);
        const shown = allQuizzo ? nights : nights.slice(0, QUIZZO_SHORT);
        out.push({ type: 'heading', key: 'quizzo', title: day === today ? 'Quizzo Tonight' : `Quizzo ${day}`, note: `${nights.length} trivia ${nights.length === 1 ? 'night' : 'nights'}` });
        shown.forEach((night, i) => out.push({ type: 'quizzo', key: `quizzo-${i}-${night.bar}`, night }));
        if (nights.length > shown.length) out.push({ type: 'more', key: 'quizzo-more', count: nights.length - shown.length });
        out.push({ type: 'credit', key: 'quizzo-credit', text: 'From a list kept by Philly quizzo fans.', link: { label: 'See it or add a night', url: QUIZZO_SHEET_URL } });
      }
    }

    // A copy kept for hours can hold last night's shows.
    const shows = events.filter(event => event.date >= ymd(now));
    if (shows.length) {
      out.push({ type: 'heading', key: 'events', title: 'Concerts & Shows', note: 'This week' });
      let lastDay = '';
      for (const event of shows) {
        if (event.date !== lastDay) {
          lastDay = event.date;
          out.push({ type: 'day', key: `day-${event.date}`, label: dayLabel(event.date, now) });
        }
        out.push({ type: 'event', key: `event-${event.id}`, event });
      }
      const from = new Set(shows.map(event => event.source ?? 'ticketmaster'));
      if (from.has('ticketmaster')) out.push({ type: 'credit', key: 'credit-ticketmaster', text: 'Listings and tickets from Ticketmaster.' });
      if (from.has('seatgeek')) out.push({ type: 'seatgeek', key: 'credit-seatgeek' });
      if (from.has('club') && clubs?.length) out.push({ type: 'credit', key: 'credit-clubs', text: `Shows from ${clubs.join(' and ')}'s own listings.` });
    }

    // The papers' events sections first, then today's roundups from the feed.
    const seen = new Set<string>();
    const stories = [...(picks ?? []).map(asStory), ...roundups].filter(item => !seen.has(item.url) && !!seen.add(item.url)).slice(0, ROUNDUPS_MAX);
    if (stories.length) {
      out.push({ type: 'heading', key: 'roundups', title: 'From the Local Papers' });
      stories.forEach(item => out.push({ type: 'story', key: `story-${item.id}`, item }));
    }
    return out;
    // `now` is the moment the page was drawn; a new day redraws it anyway.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, roundups, allQuizzo]);

  const renderRow = ({ item: row }: { item: Row }) => {
    switch (row.type) {
      case 'heading':
        return (
          <View style={[styles.heading, { borderTopColor: colors.text }]}>
            <ThemedText style={styles.headingTitle} accessibilityRole="header">{row.title}</ThemedText>
            {row.note && <ThemedText style={styles.headingNote}>{row.note}</ThemedText>}
          </View>
        );
      case 'day':
        return <ThemedText style={styles.day}>{row.label}</ThemedText>;
      case 'event': {
        const { event } = row;
        const when = [event.time ? clockTime(event.time) : null, event.venue].filter(Boolean).join(' · ');
        return (
          <TouchableOpacity
            style={styles.event}
            onPress={tapped(() => open(event.url))}
            accessibilityRole="link"
            accessibilityHint={OPENS[event.source ?? 'ticketmaster']}
          >
            <View style={styles.words}>
              <ThemedText style={styles.eventName} numberOfLines={3}>{event.name}</ThemedText>
              {when ? <ThemedText style={styles.meta}>{when}</ThemedText> : null}
              {(event.kind || event.moreDates) && (
                <View style={styles.tags}>
                  {event.kind && (
                    <View style={styles.tag}>
                      <Text style={styles.tagText}>{event.kind}</Text>
                    </View>
                  )}
                  {event.moreDates ? <ThemedText style={styles.meta}>+{event.moreDates} more {event.moreDates === 1 ? 'date' : 'dates'}</ThemedText> : null}
                </View>
              )}
            </View>
            {event.image && <ArticleImage uri={event.image} variant="thumb" />}
          </TouchableOpacity>
        );
      }
      case 'quizzo': {
        const { night } = row;
        const where = [night.neighborhood, night.prize ? `Prize: ${night.prize}` : null].filter(Boolean).join(' · ');
        const weeks = whichWeeks(night);
        return (
          <View style={styles.quizzo} accessible accessibilityLabel={[night.time, night.bar, where, weeks, night.note].filter(Boolean).join(', ')}>
            <ThemedText style={styles.quizzoTime}>{night.time ?? '—'}</ThemedText>
            <View style={styles.words}>
              <ThemedText style={styles.quizzoBar}>{night.bar}</ThemedText>
              {where ? <ThemedText style={styles.meta}>{where}</ThemedText> : null}
              {weeks || night.note ? <ThemedText style={styles.meta}>{[weeks, night.note].filter(Boolean).join(' · ')}</ThemedText> : null}
            </View>
          </View>
        );
      }
      case 'more':
        return (
          <TouchableOpacity style={styles.more} onPress={() => setAllQuizzo(true)} accessibilityRole="button">
            <ThemedText style={styles.moreText}>Show {row.count} more</ThemedText>
          </TouchableOpacity>
        );
      case 'credit':
        return (
          <ThemedText style={styles.credit}>
            {row.text}
            {row.link && (
              <>
                {' '}
                <Text style={[styles.creditLink, { color: colors.text }]} onPress={() => open(row.link!.url)} accessibilityRole="link">
                  {row.link.label}
                </Text>
              </>
            )}
          </ThemedText>
        );
      // SeatGeek's terms: its logo, unaltered, linked to its home page.
      case 'seatgeek':
        return (
          <View style={styles.logoCredit}>
            <ThemedText style={[styles.credit, styles.logoCreditText]}>Listings and tickets from</ThemedText>
            <TouchableOpacity onPress={() => open(SEATGEEK_HOME)} accessibilityRole="link" accessibilityLabel="SeatGeek" hitSlop={10}>
              <Image source={scheme === 'dark' ? SEATGEEK_LOGO_WHITE : SEATGEEK_LOGO} style={styles.logo} contentFit="contain" />
            </TouchableOpacity>
          </View>
        );
      case 'story':
        return (
          <TouchableOpacity style={styles.event} onPress={tapped(() => onOpenArticle(row.item))} accessibilityRole="link">
            <View style={styles.words}>
              <ThemedText style={styles.eventName} numberOfLines={3}>{row.item.title}</ThemedText>
              <ThemedText style={styles.meta}>{row.item.source.name}</ThemedText>
            </View>
            {row.item.imageUrl && <ArticleImage uri={row.item.imageUrl} variant="thumb" />}
          </TouchableOpacity>
        );
    }
  };

  return (
    <FlatList
      ref={listRef}
      testID="going-out-list"
      data={rows}
      keyExtractor={row => row.key}
      renderItem={renderRow}
      onScroll={onScroll}
      scrollEventThrottle={16}
      contentContainerStyle={{ paddingBottom: bottomInset + 24 }}
      ListEmptyComponent={
        <View style={styles.empty}>
          {state.status === 'loading' ? (
            <BulbLoader />
          ) : (
            <ThemedText style={styles.emptyText}>
              {state.status === 'failed' ? "Couldn't load what's on. Check your connection." : `Nothing listed in ${cityName} this week yet.`}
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
  day: {
    marginHorizontal: 16,
    marginTop: 14,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    opacity: 0.7,
  },
  event: {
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
  eventName: {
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
  tags: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  tag: {
    backgroundColor: AccentColor,
    borderRadius: 3,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  tagText: {
    color: OnAccent,
    fontSize: 11,
    fontWeight: '700',
  },
  quizzo: {
    marginHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Divider,
  },
  quizzoTime: {
    width: 68,
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 22,
  },
  quizzoBar: {
    fontSize: 16,
    lineHeight: 22,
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
  logoCredit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 8,
  },
  logoCreditText: {
    marginHorizontal: 0,
    marginTop: 0,
  },
  // The logo's own shape, 169 × 120.
  logo: {
    width: 31,
    height: 22,
  },
  creditLink: {
    textDecorationLine: 'underline',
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
