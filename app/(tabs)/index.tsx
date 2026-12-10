import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import * as Speech from 'expo-speech';
import { router, useFocusEffect } from 'expo-router';
import { ComponentProps, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Linking, Platform, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ArticleImage } from '@/components/ArticleImage';
import { CoverageComparisonModal } from '@/components/CoverageComparisonModal';
import { DeadlinesCard } from '@/components/DeadlinesCard';
import { FilterMenu } from '@/components/FilterMenu';
import { IlluminateButton } from '@/components/IlluminateButton';
import { IlluminateModal } from '@/components/IlluminateModal';
import { PaywallModal } from '@/components/PaywallModal';
import { TodayCard, TodayState } from '@/components/TodayCard';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { DISABLED_BY_DEFAULT_SOURCES, feedServesRegion, isLocalFeed, LEAN_LABELS, REGION_LABELS, RSS_FEEDS } from '@/constants/newsConfig';
import { AccentColor, Colors, Divider, HeadlineFont, OnAccent } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useProStatus } from '@/hooks/use-pro-status';
import { aiService } from '@/services/aiService';
import { briefingService } from '@/services/briefingService';
import { cacheService } from '@/services/cacheService';
import { crossLeanService } from '@/services/crossLeanService';
import { deadlineService, SavedDeadline } from '@/services/deadlineService';
import { engagementService } from '@/services/engagementService';
import { FlagReason, flagService } from '@/services/flagService';
import { newsService } from '@/services/newsService';
import { notificationService } from '@/services/notificationService';
import { PreferenceBucket, preferencesService } from '@/services/preferencesService';
import { todayService } from '@/services/todayService';
import { AIExplanation, Deadline, NewsItem } from '@/types/news';
import { applyEngagementRanking } from '@/utils/engagementRanking';
import { formatCount } from '@/utils/formatCount';
import { logger } from '@/utils/logger';
import { isPaywallError, PaywallReason } from '@/utils/paywallError';
import { formatRelativeTime } from '@/utils/relativeTime';
import { splitLocalStories } from '@/utils/localStories';
import { pickTodayCandidates } from '@/utils/todayCandidates';
import { computeRelevanceTeaser } from '@/utils/relevanceTeaser';
import { buildRelatedArticlesIndex } from '@/utils/storyClustering';
import { pickTopStories } from '@/utils/topStories';

const BRIEFING_STORY_COUNT = 5;
// The spoken briefing mixes local and national rather than going all-local.
const BRIEFING_LOCAL_COUNT = 2;
// How many stories sit under "Top Stories" (see utils/topStories.ts)
// before the "More" section starts.
const TOP_STORIES_COUNT = 3;

type FeedRow =
  | { type: 'header'; key: string; label: string }
  | { type: 'article'; key: string; item: NewsItem; isLead: boolean };

type BriefingState = 'idle' | 'loading' | 'speaking' | 'error';
type MaterialIconName = ComponentProps<typeof MaterialIcons>['name'];

const BRIEFING_ICON: Record<BriefingState, MaterialIconName> = {
  idle: 'headset',
  loading: 'hourglass-empty',
  speaking: 'stop',
  error: 'warning',
};

// iOS can't present a modal while another is still animating closed, so
// opening the paywall straight after dismissing the Illuminate sheet
// would silently do nothing there. Other platforms don't need the wait.
const MODAL_HANDOFF_DELAY_MS = Platform.OS === 'ios' ? 450 : 0;

const BRIEFING_LABEL: Record<BriefingState, string> = {
  idle: 'Listen to your daily briefing',
  loading: 'Preparing your briefing...',
  speaking: 'Stop briefing',
  error: 'Briefing unavailable — tap to retry',
};

export default function HomeScreen() {
  const [news, setNews] = useState<NewsItem[]>([]);
  const [filteredNews, setFilteredNews] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedItem, setSelectedItem] = useState<NewsItem | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [filterMenuVisible, setFilterMenuVisible] = useState(false);
  const [illuminateLoading, setIlluminateLoading] = useState(false);
  const [explanation, setExplanation] = useState<AIExplanation | null>(null);
  const [explanationBucket, setExplanationBucket] = useState<PreferenceBucket | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [readerBucket, setReaderBucket] = useState<PreferenceBucket | null>(null);

  // True once every source has loaded, not just the first (see loadNews).
  const [feedComplete, setFeedComplete] = useState(false);
  const [today, setToday] = useState<TodayState>({ status: 'hidden' });

  const [deadlines, setDeadlines] = useState<SavedDeadline[]>([]);
  const [deadlineNotice, setDeadlineNotice] = useState<string | null>(null);

  const [rssSources, setRssSources] = useState<string[]>([]);
  const [redditSources, setRedditSources] = useState<string[]>([]);
  const [defaultSources, setDefaultSources] = useState<string[]>([]);
  const [selectedSources, setSelectedSources] = useState<Set<string>>(new Set());

  const [comparisonItem, setComparisonItem] = useState<NewsItem | null>(null);
  const [comparisonVisible, setComparisonVisible] = useState(false);

  const [briefingState, setBriefingState] = useState<BriefingState>('idle');

  const [paywallVisible, setPaywallVisible] = useState(false);
  const [paywallReason, setPaywallReason] = useState<PaywallReason | null>(null);
  const proStatus = useProStatus();
  const briefingIsProOnly = proStatus.paywallEnabled && !proStatus.isPro;

  const [engagementScores, setEngagementScores] = useState<Record<string, number>>({});
  // When the currently-open explanation actually became visible (loading
  // finished) - a ref, not state, since it doesn't need to trigger a
  // re-render, just be read back in handleCloseModal (§18.2).
  const explanationReadyAt = useRef<number | null>(null);

  const colorScheme = useColorScheme() ?? 'light';
  // insets.top is the status bar/notch height - 0 on web and most Android,
  // ~44-59 on a notched/Dynamic Island iPhone. Added on top of a fixed gap
  // so the header sits right below it instead of either overlapping it or
  // leaving a fixed 60px gap that's only correct for one specific device.
  const insets = useSafeAreaInsets();

  // Stop any in-progress speech if the screen unmounts - otherwise audio
  // would keep playing after the user navigates away.
  useEffect(() => {
    return () => {
      Speech.stop();
    };
  }, []);

  useEffect(() => {
    engagementService.getEngagementScores().then(setEngagementScores);
  }, []);

  // Clustered over the full fetched list, not the source-filtered one - a
  // user who's hidden a source in the filter menu should still be able to
  // discover that it covered a story they're reading elsewhere.
  const relatedArticlesIndex = useMemo(() => buildRelatedArticlesIndex(news), [news]);

  // §18.2 "cheap MVP": a light, bounded re-rank using this device's own
  // engagement history - see utils/engagementRanking.ts. Recomputed
  // whenever the feed or the tracked scores change, so it stays current
  // as the reader engages with more articles in the same session.
  const rankedNews = useMemo(
    () => applyEngagementRanking(filteredNews, engagementScores),
    [filteredNews, engagementScores]
  );

  const readerRegion = readerBucket?.region ?? 'unspecified';
  const { local: localStories, rest: otherStories } = useMemo(
    () => splitLocalStories(rankedNews, readerRegion),
    [rankedNews, readerRegion]
  );

  const topStories = useMemo(
    () => pickTopStories(otherStories, relatedArticlesIndex, TOP_STORIES_COUNT, localStories),
    [otherStories, relatedArticlesIndex, localStories]
  );
  const moreStories = useMemo(() => {
    const topIds = new Set(topStories.map(item => item.id));
    return otherStories.filter(item => !topIds.has(item.id));
  }, [otherStories, topStories]);

  // Splits the ranked list into city / "Top Stories" / "More" sections for
  // display only - a synthetic row list is simpler here than switching
  // FlatList to a SectionList, and keeps the single lead-card special case
  // (first row) in one place.
  const feedRows = useMemo<FeedRow[]>(() => {
    if (rankedNews.length === 0) {
      return [];
    }
    const rows: FeedRow[] = [];
    const addSection = (key: string, label: string, items: NewsItem[]) => {
      if (items.length === 0) return;
      // Only the very first story on the screen gets the lead card.
      const isFirstSection = rows.length === 0;
      rows.push({ type: 'header', key, label });
      items.forEach((item, i) => {
        rows.push({ type: 'article', key: item.id, item, isLead: isFirstSection && i === 0 });
      });
    };
    if (readerRegion !== 'unspecified') {
      addSection('header-local', `Local News · ${REGION_LABELS[readerRegion].replace(/^the /, '')}`, localStories);
    }
    addSection('header-top', 'Top Stories', topStories);
    addSection('header-more', 'More', moreStories);
    return rows;
  }, [rankedNews, readerRegion, localStories, topStories, moreStories]);

  // The city the current feed was fetched for - a change in Settings
  // refetches on return (see the focus effect below).
  const loadedRegion = useRef<PreferenceBucket['region'] | null>(null);

  const loadNews = async (forceRefresh = false, resetSources = false) => {
    setFeedComplete(false);
    try {
      if (forceRefresh) {
        await newsService.clearCache();
      }
      const preferences = await preferencesService.getPreferences();
      const userRegion = preferencesService.getPreferenceBucket(preferences).region;
      loadedRegion.current = userRegion;
      
      // Render each source's articles as soon as it finishes instead of
      // waiting for all ~13 to settle - one slow/failing source (the CORS
      // proxy web relies on is intermittently slow) no longer holds the
      // fast ones hostage. setLoading(false) fires on the very first batch
      // so the spinner clears the moment there's anything to show.
      const items = await newsService.fetchAllNews(
        undefined,
        partial => {
          setNews(partial);
          setLoading(false);
        },
        userRegion
      );
      setNews(items);

      const rss = Array.from(
        new Set(items.filter(item => item.source.type === 'rss').map(item => item.source.name))
      ).sort();
      
      const reddit = Array.from(
        new Set(items.filter(item => item.source.type === 'reddit').map(item => item.source.name))
      ).sort();
      
      setRssSources(rss);
      setRedditSources(reddit);
      
      // §17.4: only the reader's own city's local sources are fetched at
      // all (newsService.feedsForRegion); this keeps any stray one off.
      const defaults = [...rss, ...reddit].filter(source => {
        if (DISABLED_BY_DEFAULT_SOURCES.includes(source as any)) {
          return false;
        }
        const feed = RSS_FEEDS.find(f => f.name === source);
        return !feed || !isLocalFeed(feed) || feedServesRegion(feed, userRegion);
      });
      setDefaultSources(defaults);
      if (selectedSources.size === 0 || resetSources) {
        setSelectedSources(new Set(defaults));
      }
    } catch (error) {
      logger.error('Error loading news:', error);
    } finally {
      setFeedComplete(true);
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (selectedSources.size === 0) {
      setFilteredNews(news);
    } else {
      const filtered = news.filter(item => selectedSources.has(item.source.name));
      setFilteredNews(filtered);
    }
  }, [news, selectedSources]);

  // Deadlines from stories that affect the reader, kept on the phone.
  useEffect(() => {
    let stale = false;
    deadlineService.list(readerRegion).then(list => {
      if (!stale) setDeadlines(list);
    });
    return () => {
      stale = true;
    };
  }, [readerRegion]);

  const saveDeadlines = async (found: { item: NewsItem; deadline?: Deadline }[], region: PreferenceBucket['region']) => {
    const real = found.flatMap(({ item, deadline }) => (deadline ? [{ item, deadline }] : []));
    if (real.length === 0) return;
    await deadlineService.add(real, region);
    setDeadlines(await deadlineService.list(region));
  };

  const handleToggleReminder = async (deadline: SavedDeadline) => {
    const outcome = await deadlineService.toggleReminder(deadline.id);
    setDeadlineNotice(
      outcome === 'permission-denied'
        ? 'Notifications are off for Lightbulb. Turn them on in your phone settings, then try again.'
        : outcome === 'too-late' ? "It's too late to set a reminder for this one." : null
    );
    setDeadlines(await deadlineService.list(readerRegion));
  };

  const handleDismissDeadline = async (deadline: SavedDeadline) => {
    await deadlineService.dismiss(deadline.id);
    setDeadlines(await deadlineService.list(readerRegion));
  };

  // "What affects you today". Waits for the whole feed, since the first
  // source to land is rarely the reader's city. Works from `news` rather
  // than the derived lists, which are a render behind at that moment.
  // Re-asked on a new city or age, or a refresh - todayService keeps the
  // answer, so most of those never reach the network.
  const shownTodayKey = useRef<string | null>(null);
  const todayKey = readerBucket ? `${readerBucket.region}|${readerBucket.age}` : null;
  useEffect(() => {
    if (!feedComplete || !readerBucket) return;
    if (readerBucket.region === 'unspecified') {
      setToday({ status: 'needs-city' });
      return;
    }
    const visible = selectedSources.size === 0 ? news : news.filter(item => selectedSources.has(item.source.name));
    const candidates = pickTodayCandidates(visible, relatedArticlesIndex, readerBucket.region);
    if (candidates.length === 0) {
      setToday({ status: 'hidden' });
      return;
    }
    let stale = false;
    // Keep the current answer up during a refresh, but never another city's.
    const sameReader = shownTodayKey.current === todayKey;
    shownTodayKey.current = todayKey;
    setToday(current => (sameReader && current.status === 'ready' ? current : { status: 'loading' }));
    todayService.getToday(candidates, relatedArticlesIndex, readerBucket).then(async stories => {
      if (stale) return;
      setToday(stories ? { status: 'ready', stories } : { status: 'hidden' });
      await saveDeadlines((stories ?? []).map(({ item, deadline }) => ({ item, deadline })), readerBucket.region);
    });
    return () => {
      stale = true;
    };
    // Not on source filters: unticking one shouldn't re-ask.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feedComplete, todayKey]);

  // Intentionally mount-only: loadNews reads selectedSources but we only
  // want the initial fetch here, not a refetch every time filters change.
  // forceRefresh is false so a fresh cache from a previous session is used
  // instead of always hitting the network on cold start.
  useEffect(() => {
    loadNews(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-read preferences whenever the feed comes back into view, so a
  // change on the Settings tab shows up without a restart: the §17.1
  // teaser updates, and a new city refetches with its own local sources.
  useFocusEffect(
    useCallback(() => {
      notificationService.sync();
      preferencesService.getPreferences().then(preferences => {
        const bucket = preferencesService.getPreferenceBucket(preferences);
        setReaderBucket(bucket);
        if (loadedRegion.current !== null && loadedRegion.current !== bucket.region) {
          setRefreshing(true);
          loadNews(true, true);
        }
      });
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadNews(true);
  };

  const handleOpenArticle = async (item: NewsItem) => {
    try {
      const supported = await Linking.canOpenURL(item.url);
      if (supported) {
        await Linking.openURL(item.url);
      } else {
        logger.error('Cannot open URL:', item.url);
      }
    } catch (error) {
      logger.error('Error opening URL:', error);
    }

    // §17.7 - fire-and-forget, purely descriptive tracking; never blocks
    // opening the article. Only sources tagged with a lean (§13/§17.7) can
    // register a cross-lean open - Reddit sources have no RSS_FEEDS entry.
    const sourceConfig = RSS_FEEDS.find(feed => feed.name === item.source.name);
    if (sourceConfig) {
      const preferences = await preferencesService.getPreferences();
      const bucket = preferencesService.getPreferenceBucket(preferences);
      crossLeanService.recordOpen(bucket.stance, item.source.name, sourceConfig.lean);
    }
  };

  const handleShowComparison = (item: NewsItem) => {
    setComparisonItem(item);
    setComparisonVisible(true);
  };

  const handleCloseComparison = () => {
    setComparisonVisible(false);
    setComparisonItem(null);
  };

  const renderRelevanceTeaser = (item: NewsItem) => {
    if (!readerBucket) {
      return null;
    }
    const teaser = computeRelevanceTeaser(item, readerBucket);
    if (!teaser) {
      return null;
    }

    return (
      <View style={[styles.teaserBadge, { backgroundColor: Colors[colorScheme].accentSoft }]}>
        <Text style={[styles.teaserText, { color: Colors[colorScheme].accent }]}>Relevant to you: {teaser.label}</Text>
      </View>
    );
  };

  // §16.3 #6: static lookup, no AI call - Reddit items have no RSS_FEEDS
  // entry (same "no entry" case §17.7's cross-lean tracking already
  // handles), so they never show a badge either. Labeled "Source: X", not
  // just "X" - this is a blanket characterization of the outlet, reused
  // on every one of its articles regardless of that article's actual
  // content (a weather story from a left-leaning-tagged outlet still
  // shows "Source: Left-leaning") - the label needs to say what it's
  // describing, or it reads as a claim about the specific article.
  const renderLeanTag = (item: NewsItem) => {
    const sourceConfig = RSS_FEEDS.find(feed => feed.name === item.source.name);
    const leanLabel = sourceConfig && LEAN_LABELS[sourceConfig.lean];
    if (!leanLabel) {
      return null;
    }
    return <ThemedText style={styles.leanTag}> • Source: {leanLabel}</ThemedText>;
  };

  // Only Reddit items carry score/commentCount (see newsService's Reddit
  // parsing) - RSS items have neither, so this renders nothing for them
  // rather than showing a partial/fake stat.
  const renderEngagementStats = (item: NewsItem) => {
    if (item.score === undefined && item.commentCount === undefined) {
      return null;
    }
    return (
      <View style={styles.engagementRow}>
        {item.score !== undefined && (
          <View style={styles.rowWithGap}>
            <MaterialIcons name="arrow-upward" size={12} color={Colors[colorScheme].text} style={styles.engagementIcon} />
            <Text style={styles.engagementText}>{formatCount(item.score)}</Text>
          </View>
        )}
        {item.commentCount !== undefined && (
          <View style={styles.rowWithGap}>
            <MaterialIcons name="chat-bubble-outline" size={12} color={Colors[colorScheme].text} style={styles.engagementIcon} />
            <Text style={styles.engagementText}>{formatCount(item.commentCount)}</Text>
          </View>
        )}
      </View>
    );
  };

  const renderComparisonPill = (item: NewsItem) => {
    const related = relatedArticlesIndex.get(item.id);
    if (!related || related.length === 0) {
      return null;
    }

    return (
      <TouchableOpacity style={[styles.comparisonRow, styles.rowWithGap]} onPress={() => handleShowComparison(item)}>
        <MaterialIcons name="compare-arrows" size={14} color={Colors[colorScheme].text} style={styles.comparisonIcon} />
        <Text style={styles.comparisonText}>
          See how {related.length} other {related.length === 1 ? 'outlet' : 'outlets'} covered this
        </Text>
      </TouchableOpacity>
    );
  };

  const handleIlluminate = async (item: NewsItem) => {
    setSelectedItem(item);
    setModalVisible(true);
    setIlluminateLoading(true);
    setExplanation(null);
    setFromCache(false);

    try {
      const preferences = await preferencesService.getPreferences();
      const bucket = preferencesService.getPreferenceBucket(preferences);
      setExplanationBucket(bucket);
      const cached = await cacheService.getExplanation(item, bucket);
      if (cached.fact && cached.relevance) {
        setFromCache(true);
      }

      const result = await aiService.explainNews(item, relatedArticlesIndex.get(item.id) ?? []);
      setExplanation(result);
      if (result.deadline && result.level !== 'none') {
        saveDeadlines([{ item, deadline: result.deadline }], bucket.region);
      }
      // Dwell time starts once the explanation is actually visible, not
      // from when the modal opened - the loading spinner shouldn't count
      // toward "read fully" (§18.2).
      explanationReadyAt.current = Date.now();
    } catch (error) {
      if (isPaywallError(error)) {
        handleCloseModal();
        setTimeout(() => openPaywall(error.reason), MODAL_HANDOFF_DELAY_MS);
        return;
      }
      logger.error('Error getting AI explanation:', error);
    } finally {
      setIlluminateLoading(false);
    }
  };

  const openPaywall = (reason: PaywallReason | null) => {
    setPaywallReason(reason);
    setPaywallVisible(true);
  };

  const handleProUnlocked = () => {
    proStatus.setIsPro(true);
    setPaywallVisible(false);
    setPaywallReason(null);
  };

  const handleCloseModal = () => {
    if (selectedItem && explanationReadyAt.current !== null) {
      const dwellMs = Date.now() - explanationReadyAt.current;
      engagementService.recordIlluminateSession(selectedItem.source.name, dwellMs).then(() =>
        engagementService.getEngagementScores().then(setEngagementScores)
      );
    }
    explanationReadyAt.current = null;

    setModalVisible(false);
    setSelectedItem(null);
    setExplanation(null);
    setExplanationBucket(null);
    setFromCache(false);
  };

  const handleFlag = async (flaggedField: FlagReason, freeText?: string) => {
    if (!selectedItem || !explanationBucket) return;
    await flagService.submitFlag({ url: selectedItem.url, bucket: explanationBucket, flaggedField, freeText });
  };

  const handleToggleSource = (source: string) => {
    const newSelected = new Set(selectedSources);
    if (newSelected.has(source)) {
      newSelected.delete(source);
    } else {
      newSelected.add(source);
    }
    setSelectedSources(newSelected);
  };

  const handleSelectAll = () => {
    setSelectedSources(new Set([...rssSources, ...redditSources]));
  };

  const handleClearAll = () => {
    setSelectedSources(new Set());
  };

  const handleToggleFilterMenu = () => {
    setFilterMenuVisible(!filterMenuVisible);
  };

  const handleCloseFilterMenu = () => {
    setFilterMenuVisible(false);
  };

  const handleToggleBriefing = async () => {
    if (briefingState === 'speaking') {
      await Speech.stop();
      setBriefingState('idle');
      return;
    }
    if (briefingState === 'loading') {
      return;
    }
    // Skip the round trip when we already know the server will say no.
    if (briefingIsProOnly) {
      openPaywall('pro_feature');
      return;
    }

    setBriefingState('loading');
    try {
      const briefingStories = [...localStories.slice(0, BRIEFING_LOCAL_COUNT), ...topStories, ...moreStories].slice(0, BRIEFING_STORY_COUNT);
      const preferences = await preferencesService.getPreferences();
      const bucket = preferencesService.getPreferenceBucket(preferences);
      const script = await briefingService.getScript(briefingStories, bucket);

      setBriefingState('speaking');
      Speech.speak(script, {
        onDone: () => setBriefingState('idle'),
        onStopped: () => setBriefingState('idle'),
        onError: (error) => {
          logger.error('Error speaking briefing:', error);
          setBriefingState('idle');
        },
      });
    } catch (error) {
      if (isPaywallError(error)) {
        setBriefingState('idle');
        openPaywall(error.reason);
        return;
      }
      logger.error('Error generating briefing:', error);
      setBriefingState('error');
    }
  };

  const totalSources = rssSources.length + redditSources.length;
  // Some sources are off until chosen, so "filtered" means changed from that.
  const isFiltered = selectedSources.size !== defaultSources.length || defaultSources.some(source => !selectedSources.has(source));

  if (loading) {
    return (
      <ThemedView style={styles.centered}>
        <ActivityIndicator size="large" color={Colors[colorScheme].tint} />
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <ThemedView
        style={[
          styles.stickyHeader,
          { paddingTop: insets.top + 12, zIndex: filterMenuVisible ? 1001 : 1 },
        ]}
      >
        <TouchableOpacity
          style={[styles.hamburgerButton, isFiltered && styles.hamburgerActive]}
          onPress={handleToggleFilterMenu}
          accessibilityLabel={
            selectedSources.size < totalSources
              ? `Open source filters. ${selectedSources.size} of ${totalSources} sources selected.`
              : 'Open source filters'
          }
        >
          <MaterialIcons
            name={filterMenuVisible ? 'close' : 'filter-list'}
            size={24}
            color={isFiltered ? OnAccent : Colors[colorScheme].text}
          />
        </TouchableOpacity>

        <View style={styles.headerContent}>
          <Text style={[
            styles.logo,
            { color: Colors[colorScheme].text }
          ]}>
            Lightbulb
          </Text>
          <ThemedText style={styles.subtitle}>Illuminating the news</ThemedText>
        </View>

        <View style={styles.headerRight} />
      </ThemedView>

      {filteredNews.length > 0 && (
        <TouchableOpacity
          style={[styles.briefingBanner, { backgroundColor: Colors[colorScheme].accentSoft }]}
          onPress={handleToggleBriefing}
          disabled={briefingState === 'loading'}
        >
          <View style={styles.briefingRow}>
            <MaterialIcons name={BRIEFING_ICON[briefingState]} size={16} color={Colors[colorScheme].accent} />
            <Text style={[styles.briefingText, { color: Colors[colorScheme].accent }]}>
              {BRIEFING_LABEL[briefingState]}
              {briefingIsProOnly && briefingState === 'idle' ? ' · Pro' : ''}
            </Text>
          </View>
        </TouchableOpacity>
      )}

      <FlatList
        data={feedRows}
        ListHeaderComponent={
          filteredNews.length > 0 ? (
            <>
              <TodayCard state={today} onPickCity={() => router.push('/explore')} onOpenStory={story => handleIlluminate(story.item)} />
              <DeadlinesCard
                deadlines={deadlines}
                canRemind={notificationService.isSupported()}
                notice={deadlineNotice}
                onOpen={deadline => handleIlluminate(deadline.item)}
                onToggleReminder={handleToggleReminder}
                onDismiss={handleDismissDeadline}
              />
            </>
          ) : null
        }
        keyExtractor={(row) => row.key}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        renderItem={({ item: row }) => {
          if (row.type === 'header') {
            return <ThemedText style={styles.sectionHeader}>{row.label}</ThemedText>;
          }
          const { item, isLead } = row;
          return (
            <ThemedView style={styles.card}>
              <TouchableOpacity onPress={() => handleOpenArticle(item)}>
                <ThemedText
                  numberOfLines={3}
                  style={[styles.titleLink, isLead && styles.leadTitle]}
                >
                  {item.title}
                </ThemedText>
              </TouchableOpacity>
              {renderRelevanceTeaser(item)}
              {item.imageUrl && (
                <TouchableOpacity onPress={() => handleOpenArticle(item)}>
                  <ArticleImage uri={item.imageUrl} variant={isLead ? 'lead' : 'default'} />
                </TouchableOpacity>
              )}
              <ThemedView style={styles.metadata}>
                <View style={styles.sourceContainer}>
                  {item.source.icon && (
                    <Image
                      source={{ uri: item.source.icon }}
                      style={styles.sourceIcon}
                    />
                  )}
                  <ThemedText style={styles.source} numberOfLines={2}>
                    {item.source.name}
                    {renderLeanTag(item)}
                    {' • '}{formatRelativeTime(item.publishedAt)}
                  </ThemedText>
                </View>
                <IlluminateButton onPress={() => handleIlluminate(item)} />
              </ThemedView>
              {renderEngagementStats(item)}
              {renderComparisonPill(item)}
            </ThemedView>
          );
        }}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <ThemedText style={styles.emptyText}>
              No articles from selected sources.{'\n'}
              Try selecting more sources from the filter menu.
            </ThemedText>
          </View>
        }
      />

      <IlluminateModal
        visible={modalVisible}
        onClose={handleCloseModal}
        title={selectedItem?.title || ''}
        sourceName={selectedItem?.source.name}
        url={selectedItem?.url}
        loading={illuminateLoading}
        fromCache={fromCache}
        explanation={explanation ?? undefined}
        bucket={explanationBucket ?? undefined}
        onFlag={handleFlag}
        onPeekLens={selectedItem ? (lensBucket) => aiService.peekRelevance(selectedItem, lensBucket, relatedArticlesIndex.get(selectedItem.id) ?? []) : undefined}
        onUpgrade={() => {
          handleCloseModal();
          setTimeout(() => openPaywall('pro_feature'), MODAL_HANDOFF_DELAY_MS);
        }}
      />

      <PaywallModal
        visible={paywallVisible}
        onClose={() => setPaywallVisible(false)}
        onProUnlocked={handleProUnlocked}
        reason={paywallReason}
        freeDailyLimit={proStatus.freeDailyLimit}
      />

      <FilterMenu
        visible={filterMenuVisible}
        onClose={handleCloseFilterMenu}
        rssSources={rssSources}
        redditSources={redditSources}
        selectedSources={selectedSources}
        onToggleSource={handleToggleSource}
        onSelectAll={handleSelectAll}
        onClearAll={handleClearAll}
        readerRegion={readerBucket?.region ?? 'unspecified'}
      />

      <CoverageComparisonModal
        visible={comparisonVisible}
        onClose={handleCloseComparison}
        mainItem={comparisonItem}
        relatedItems={comparisonItem ? relatedArticlesIndex.get(comparisonItem.id) ?? [] : []}
        onOpenArticle={handleOpenArticle}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stickyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 20,
    paddingBottom: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Divider,
  },
  hamburgerButton: {
    padding: 8,
    marginRight: 12,
    borderRadius: 20,
  },
  hamburgerActive: {
    backgroundColor: AccentColor,
  },
  headerContent: {
    flex: 1,
    alignItems: 'center',
  },
  headerRight: {
    width: 40,
  },
  briefingBanner: {
    marginHorizontal: 16,
    marginTop: 12,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  briefingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  briefingText: {
    fontSize: 14,
    fontWeight: '600',
  },
  logo: {
    fontFamily: HeadlineFont,
    fontSize: 32,
    lineHeight: 40,
    letterSpacing: -1,
  },
  subtitle: {
    fontSize: 13,
    opacity: 0.6,
    letterSpacing: 0.3,
  },
  sectionHeader: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    opacity: 0.5,
    marginHorizontal: 16,
    marginTop: 20,
    marginBottom: 8,
  },
  card: {
    padding: 16,
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  titleLink: {
    fontFamily: HeadlineFont,
    fontSize: 17,
    letterSpacing: -0.3,
    lineHeight: 23,
    marginBottom: 4,
  },
  leadTitle: {
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.5,
  },
  metadata: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  sourceContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    opacity: 0.6,
    flex: 1,
  },
  sourceIcon: {
    width: 16,
    height: 16,
    marginRight: 6,
    borderRadius: 2,
  },
  source: {
    fontSize: 12,
  },
  leanTag: {
    fontSize: 12,
    opacity: 0.6,
  },
  teaserBadge: {
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  teaserText: {
    fontSize: 11,
    fontWeight: '600',
  },
  engagementRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    gap: 12,
  },
  engagementIcon: {
    opacity: 0.5,
  },
  engagementText: {
    fontSize: 12,
    opacity: 0.6,
  },
  comparisonRow: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Divider,
  },
  rowWithGap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  comparisonIcon: {
    opacity: 0.7,
  },
  comparisonText: {
    fontSize: 12,
    opacity: 0.7,
  },
  listContent: {
    paddingBottom: 20,
  },
  emptyContainer: {
    padding: 40,
    alignItems: 'center',
  },
  emptyText: {
    opacity: 0.6,
    textAlign: 'center',
    lineHeight: 22,
  },
});
