import AsyncStorage from '@react-native-async-storage/async-storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { router, useFocusEffect } from 'expo-router';
import { ComponentProps, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Image, Linking, NativeScrollEvent, NativeSyntheticEvent, Platform, RefreshControl, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { makeMutable, runOnJS } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ArticleImage } from '@/components/ArticleImage';
import { BulbLoader } from '@/components/BulbLoader';
import { CityPicker } from '@/components/CityPicker';
import { CoverageComparisonModal } from '@/components/CoverageComparisonModal';
import { DeadlinesCard } from '@/components/DeadlinesCard';
import { FilterMenu } from '@/components/FilterMenu';
import { IlluminateButton } from '@/components/IlluminateButton';
import { IlluminateModal } from '@/components/IlluminateModal';
import { FlipHint } from '@/components/FlipHint';
import { PageFlip } from '@/components/PageFlip';
import { LiveScore } from '@/components/LiveScore';
import { NationalGame } from '@/components/NationalGame';
import { PaywallModal } from '@/components/PaywallModal';
import { SectionTabs } from '@/components/SectionTabs';
import { ShrinkingLogo } from '@/components/ShrinkingLogo';
import { WeatherNow, WeatherWarning } from '@/components/WeatherNow';
import { FoodPage } from '@/components/FoodPage';
import { NeighborhoodPage } from '@/components/NeighborhoodPage';
import { GamesPage } from '@/components/GamesPage';
import { SaveButton } from '@/components/SaveButton';
import { SavedPage } from '@/components/SavedPage';
import { GoingOutPage } from '@/components/GoingOutPage';
import { noteSwipe, PageSwipe, tapped } from '@/components/SwipeToRemove';
import { TodayCard, TodayState } from '@/components/TodayCard';
import { TeamHeader } from '@/components/TeamHeader';
import { TeaserCard } from '@/components/TeaserCard';
import { teasers } from '@/utils/teaser';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { CITY_REGIONS, DISABLED_BY_DEFAULT_SOURCES, feedServesRegion, isLocalFeed, LEAN_LABELS, Region, REGION_LABELS, RSS_FEEDS } from '@/constants/newsConfig';
import { sectionsFor, SectionId } from '@/constants/sections';
import { Team, teamsFor } from '@/constants/sports';
import { AccentColor, Colors, Divider, HeadlineFont, OnAccent } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useFlipHint } from '@/hooks/use-flip-hint';
import { useWeather } from '@/hooks/use-weather';
import { useSettled } from '@/hooks/use-settled';
import { patioWeather } from '@/utils/weather';
import { useFood } from '@/hooks/use-food';
import { useNearby } from '@/hooks/use-nearby';
import { useSaved } from '@/hooks/use-saved';
import { storyToSave } from '@/services/saved';
import { useGoingOut } from '@/hooks/use-going-out';
import { usePageFlip } from '@/hooks/use-page-flip';
import { useRemovedToday } from '@/hooks/use-removed-today';
import { useProStatus } from '@/hooks/use-pro-status';
import { useScores } from '@/hooks/use-scores';
import { useSportsNews } from '@/hooks/use-sports-news';
import { aiConsentService, NOTHING_SHARED } from '@/services/aiConsentService';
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
import { canIlluminate } from '@/utils/canIlluminate';
import { applyEngagementRanking } from '@/utils/engagementRanking';
import { formatCount } from '@/utils/formatCount';
import { logger } from '@/utils/logger';
import { isPaywallError, PaywallReason } from '@/utils/paywallError';
import { speakBriefing, stopBriefing } from '@/utils/briefingVoice';
import { beginSpeechAudio, endSpeechAudio } from '@/utils/speechAudio';
import { formatRelativeTime } from '@/utils/relativeTime';
import { isRoundup } from '@/utils/goingOut';
import { isCityStory, splitLocalStories } from '@/utils/localStories';
import { moveToFront, pickLead } from '@/utils/leadStory';
import { computeRelevanceTeaser } from '@/utils/relevanceTeaser';
import { arrangeSports, SportsTag, sportsTag } from '@/utils/sportsNews';
import { liveScores, nationalGames, teamScores } from '@/utils/teamScore';
import { buildRelatedArticlesIndex } from '@/utils/storyClustering';
import { pickTopStories } from '@/utils/topStories';

// Set once a new reader has been asked for their city.
const CITY_ASKED_KEY = '@lightbulb_city_asked';

const BRIEFING_STORY_COUNT = 5;
// The spoken briefing mixes local and national rather than going all-local.
const BRIEFING_LOCAL_COUNT = 2;
// How many stories sit under "Top Stories" (see utils/topStories.ts)
// before the "More" section starts.
const TOP_STORIES_COUNT = 3;

type FeedRow =
  | { type: 'header'; key: string; label: string; team?: Team }
  | { type: 'article'; key: string; item: NewsItem; isLead: boolean; tag?: SportsTag | null };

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

// The paper's edition, under the logo.
function editionName(region: PreferenceBucket['region']): string {
  if (region === 'unspecified') return 'National edition';
  if (region === 'outside-us') return 'World edition';
  return `${cityName(region)} edition`;
}

function cityName(region: Region): string {
  return REGION_LABELS[region].replace(/^the /, '');
}

const BRIEFING_STATUS: Record<Exclude<BriefingState, 'idle'>, string> = {
  loading: 'Preparing your briefing...',
  speaking: 'Playing your daily briefing',
  error: "The briefing isn't available. Tap the icon to retry.",
};

export default function HomeScreen() {
  const [news, setNews] = useState<NewsItem[]>([]);
  const [filteredNews, setFilteredNews] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  // Waiting on a new city's news, with none of the old city's left up.
  const [switchingCity, setSwitchingCity] = useState(false);
  const [selectedItem, setSelectedItem] = useState<NewsItem | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [filterMenuVisible, setFilterMenuVisible] = useState(false);
  const [illuminateLoading, setIlluminateLoading] = useState(false);
  const [explanation, setExplanation] = useState<AIExplanation | null>(null);
  const [explanationBucket, setExplanationBucket] = useState<PreferenceBucket | null>(null);
  const [readerBucket, setReaderBucket] = useState<PreferenceBucket | null>(null);
  const [hiddenTeams, setHiddenTeams] = useState<string[]>([]);

  // True once every source has loaded, not just the first (see loadNews).
  const [feedComplete, setFeedComplete] = useState(false);
  // Ids of the city's biggest stories, biggest first (todayService).
  const [frontPage, setFrontPage] = useState<string[]>([]);
  const [today, setToday] = useState<TodayState>({ status: 'hidden' });

  const [deadlines, setDeadlines] = useState<SavedDeadline[]>([]);
  // 'first-run' before a new reader has ever been asked.
  const [cityPicker, setCityPicker] = useState<'closed' | 'open' | 'first-run'>('closed');
  // When the news on screen is a saved copy because loading failed.
  const [savedAt, setSavedAt] = useState<Date | null>(null);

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
      stopBriefing();
    };
  }, []);

  useEffect(() => {
    engagementService.getEngagementScores().then(setEngagementScores);
  }, []);

  // Clustered over the full fetched list, not the source-filtered one - a
  // user who's hidden a source in the filter menu should still be able to
  // discover that it covered a story they're reading elsewhere.
  const newsRelated = useMemo(() => buildRelatedArticlesIndex(news), [news]);

  // §18.2 "cheap MVP": a light, bounded re-rank using this device's own
  // engagement history - see utils/engagementRanking.ts. Recomputed
  // whenever the feed or the tracked scores change, so it stays current
  // as the reader engages with more articles in the same session.
  const rankedNews = useMemo(
    () => applyEngagementRanking(filteredNews, engagementScores),
    [filteredNews, engagementScores]
  );

  const readerRegion = readerBucket?.region ?? 'unspecified';

  const nearby = useNearby(readerRegion);
  const savedItems = useSaved();
  // Once shown, Saved stays for the visit, even emptied, so the page under
  // the reader's thumb doesn't vanish.
  const [hasSaved, setHasSaved] = useState(false);
  useEffect(() => {
    if (savedItems.items.length) setHasSaved(true);
  }, [savedItems.items.length]);
  const sections = useMemo(() => sectionsFor(readerRegion, hiddenTeams, nearby.neighborhood, hasSaved), [readerRegion, hiddenTeams, nearby.neighborhood, hasSaved]);
  const { pageRef, section, flip, goTo, grab, thumb, turnable, onFlipStart, onFlipEnd } = usePageFlip(sections.map(({ id }) => id), colorScheme);
  const page = useWindowDimensions();
  const inSports = section === 'sports';
  const onFront = section === 'front';
  const inGoingOut = section === 'going-out';
  const inFood = section === 'food';
  const inNeighborhood = section === 'neighborhood';
  const inGames = section === 'games';
  const inSaved = section === 'saved';
  const [savedOpened, setSavedOpened] = useState(false);
  useEffect(() => {
    if (inSaved) setSavedOpened(true);
  }, [inSaved]);
  const [gamesOpened, setGamesOpened] = useState(false);
  useEffect(() => {
    if (inGames) setGamesOpened(true);
  }, [inGames]);
  const [neighborhoodOpened, setNeighborhoodOpened] = useState(false);
  useEffect(() => {
    if (inNeighborhood) setNeighborhoodOpened(true);
  }, [inNeighborhood]);
  const flipHint = useFlipHint(
    sections.length > 1 && filteredNews.length > 0 && !loading && !switchingCity && cityPicker === 'closed' && !(modalVisible || comparisonVisible || paywallVisible || filterMenuVisible),
    !!flip || section !== 'front'
  );
  // Kept once opened, so turning back to it finds it as it was.
  const [sportsOpened, setSportsOpened] = useState(false);
  useEffect(() => {
    if (inSports) setSportsOpened(true);
  }, [inSports]);
  // The other pages are ready before they're opened, so a page doesn't turn
  // to a blank one. They load after the front, one after another, so taps
  // aren't stuck behind them; a page opened sooner loads at once.
  const othersSoon = useSettled(feedComplete, 1500);
  const othersLater = useSettled(feedComplete, 3500);
  // Scores show on the front, so they come at once.
  const hasSports = sections.some(({ id }) => id === 'sports');
  const scoresWanted = inSports || (feedComplete && hasSports);
  const sportsNewsWanted = inSports || (othersLater && hasSports);
  const [goingOutOpened, setGoingOutOpened] = useState(false);
  useEffect(() => {
    if (inGoingOut) setGoingOutOpened(true);
  }, [inGoingOut]);
  const hasGoingOut = sections.some(({ id }) => id === 'going-out');
  // Weather is for cities: the Weather Service needs a point to forecast.
  const hasWeather = CITY_REGIONS.includes(readerRegion as Region);
  // Wanted at once: the front page shows the temperature and any warning.
  const weather = useWeather(hasWeather, readerRegion);
  const goingOut = useGoingOut(inGoingOut || inNeighborhood || (othersSoon && hasGoingOut), readerRegion);
  const [foodOpened, setFoodOpened] = useState(false);
  useEffect(() => {
    if (inFood) setFoodOpened(true);
  }, [inFood]);
  const hasFood = sections.some(({ id }) => id === 'food');
  const food = useFood(inFood || inNeighborhood || (othersSoon && hasFood), readerRegion);
  const sportsNews = useSportsNews(sportsNewsWanted, readerRegion, hiddenTeams);
  const games = useScores(scoresWanted, readerRegion, hiddenTeams);
  const liveGames = useMemo(() => liveScores(teamsFor(readerRegion, hiddenTeams), games), [readerRegion, hiddenTeams, games]);
  const sportsRelated = useMemo(() => buildRelatedArticlesIndex(sportsNews.items), [sportsNews.items]);
  const relatedArticlesIndex = useMemo(() => new Map([...newsRelated, ...sportsRelated]), [newsRelated, sportsRelated]);
  // A game still shows if the team's stories are all up in Big News.
  const playing = teamsFor(readerRegion, hiddenTeams).filter(team => teamScores(team, games).length > 0).map(({ name }) => name).join();
  const sportsGroups = useMemo(() => arrangeSports(sportsNews.items, sportsRelated), [sportsNews.items, sportsRelated]);
  const sportsRows = useMemo<FeedRow[]>(() => {
    const arranged = sportsGroups;
    const bare = arranged.length > 0 ? playing.split(',').filter(name => name && !arranged.some(({ label }) => label === name)) : [];
    return [...arranged, ...bare.map(label => ({ label, items: [] }))].flatMap(({ label, items }, s) => [
      { type: 'header' as const, key: `sports-${label}`, label, team: teamsFor(readerRegion).find(({ name }) => name === label) },
      ...items.map((item, i) => ({ type: 'article' as const, key: item.id, item, isLead: s === 0 && i === 0, tag: sportsTag(item.title) })),
    ]);
  }, [sportsGroups, readerRegion, playing]);

  useEffect(() => {
    sportsRows
      .slice(0, 5)
      .forEach(row => row.type === 'article' && row.item.imageUrl && Image.prefetch(row.item.imageUrl).catch(() => {}));
  }, [sportsRows]);

  // Dragging sideways turns the page, which follows the thumb. Watched
  // where the screen is drawn, so the page never waits on the app.
  const latestGrab = useRef(grab);
  latestGrab.current = grab;
  const takeHold = useCallback((step: 1 | -1) => latestGrab.current(step), []);
  const swipe = useMemo(() => {
    const step = makeMutable<1 | -1>(1);
    const x0 = makeMutable(0);
    const holding = makeMutable(false);
    const width = page.width;
    return Gesture.Pan()
      // Sideways starts a turn; up or down first is a scroll.
      .activeOffsetX([-14, 14])
      .failOffsetY([-12, 12])
      .maxPointers(1)
      .onBegin(({ absoluteX }) => {
        x0.value = absoluteX;
        holding.value = false;
      })
      .onStart(({ absoluteX }) => {
        step.value = absoluteX < x0.value ? 1 : -1;
        // No page that way, or one's already turning.
        if (!(turnable.value & (step.value === 1 ? 2 : 1))) return;
        holding.value = true;
        thumb.outcome.value = null;
        thumb.pulled.value = 0;
        runOnJS(takeHold)(step.value);
        runOnJS(noteSwipe)();
      })
      .onUpdate(({ absoluteX }) => {
        if (!holding.value) return;
        // The page is all the way over when the thumb reaches the far side.
        const reach = Math.max(step.value === 1 ? x0.value : width - x0.value, width / 2);
        thumb.pulled.value = Math.min(1, Math.max(0, ((x0.value - absoluteX) * step.value) / reach));
      })
      .onEnd(({ velocityX }, success) => {
        if (!success || !holding.value) return;
        // A flick counts, either way; otherwise, it's whether it's half over.
        const speed = (-velocityX * step.value) / 1000;
        thumb.outcome.value = speed > 0.3 || (speed > -0.3 && thumb.pulled.value > 0.5) ? 'turned' : 'dropped';
      })
      .onFinalize(() => {
        if (holding.value) runOnJS(noteSwipe)();
        if (holding.value && thumb.outcome.value === null) thumb.outcome.value = 'dropped';
        holding.value = false;
      });
  }, [page.width, thumb, turnable, takeHold]);

  const removedToday = useRemovedToday();
  // Made for the whole city, so leave out any source this reader turned off,
  // and any story they said doesn't affect them.
  const visibleToday = useMemo<TodayState>(
    () =>
      today.status === 'ready'
        ? {
            ...today,
            stories: today.stories.filter(
              ({ item }) =>
                !(item.id in removedToday.removed) && (!rssSources.includes(item.source.name) || selectedSources.size === 0 || selectedSources.has(item.source.name))
            ),
          }
        : today,
    [today, rssSources, selectedSources, removedToday.removed]
  );
  // No "What affects you today": a taste of Going Out and Food & Drink instead.
  const noToday = visibleToday.status === 'hidden' || (visibleToday.status === 'ready' && visibleToday.stories.length === 0);
  const aroundTown = useMemo(
    () =>
      noToday
        ? teasers(goingOut.status === 'ready' ? goingOut.listings : null, food.status === 'ready' ? food.listings : null, new Date(), sportsGroups).filter(teaser =>
            sections.some(({ id }) => id === teaser.section)
          )
        : [],
    [noToday, goingOut, food, sections, sportsGroups]
  );
  const shownAbove = useMemo(() => (visibleToday.status === 'ready' ? visibleToday.stories.map(story => story.item.id) : []), [visibleToday]);
  // The local papers' own what's-on stories, for Going Out.
  const roundups = useMemo(() => filteredNews.filter(item => isRoundup(item.title) && isCityStory(item, readerRegion)), [filteredNews, readerRegion]);
  const { local: localStories, rest: otherStories } = useMemo(
    () => splitLocalStories(rankedNews, readerRegion, Date.now(), stories => pickLead(stories, frontPage, relatedArticlesIndex, shownAbove)),
    [rankedNews, readerRegion, frontPage, relatedArticlesIndex, shownAbove]
  );

  const topStories = useMemo(
    () => {
      const top = pickTopStories(otherStories, relatedArticlesIndex, TOP_STORIES_COUNT, localStories);
      return moveToFront(top, pickLead(top, frontPage, relatedArticlesIndex, shownAbove));
    },
    [otherStories, relatedArticlesIndex, localStories, frontPage, shownAbove]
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
      // The city section and Top Stories each open with a big picture.
      const hasLead = rows.length === 0 || key === 'header-top';
      rows.push({ type: 'header', key, label });
      items.forEach((item, i) => {
        rows.push({ type: 'article', key: item.id, item, isLead: hasLead && i === 0 });
      });
    };
    if (readerRegion !== 'unspecified') {
      addSection('header-local', `Local News · ${cityName(readerRegion)}`, localStories);
    }
    addSection('header-top', 'Top Stories', topStories);
    addSection('header-more', 'More', moreStories);
    return rows;
  }, [rankedNews, readerRegion, localStories, topStories, moreStories]);

  // The city the current feed was fetched for - a change in Settings
  // refetches on return (see the focus effect below).
  const loadedRegion = useRef<PreferenceBucket['region'] | null>(null);

  // Picking a city can start a second load before the first is done; only
  // the newest may touch the screen.
  const latestLoad = useRef(0);

  const loadNews = async (forceRefresh = false, resetSources = false) => {
    const load = ++latestLoad.current;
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
          if (load !== latestLoad.current) return;
          setNews(partial);
          setLoading(false);
          // Not until there's something from the new city itself.
          if (partial.some(item => RSS_FEEDS.some(feed => feed.name === item.source.name && isLocalFeed(feed)))) setSwitchingCity(false);
        },
        userRegion
      );
      if (load !== latestLoad.current) return;
      setNews(items);
      setSavedAt(newsService.savedAt ?? null);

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
      if (load === latestLoad.current) {
        setFeedComplete(true);
        setLoading(false);
        setRefreshing(false);
        setSwitchingCity(false);
      }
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

  // "What affects you today". Asked for as soon as the city is known, not
  // after the feed: the server picks it (and can be slow to wake). Asked
  // again when the feed finishes or is refreshed, which is free unless the
  // first try failed - todayService keeps the answer.
  const shownTodayKey = useRef<string | null>(null);
  const todayKey = readerBucket?.region ?? null;
  useEffect(() => {
    if (!readerBucket) return;
    if (readerBucket.region === 'unspecified') {
      setToday({ status: 'needs-city' });
      return;
    }
    let stale = false;
    // Keep the current answer up during a refresh, but never another city's.
    const sameReader = shownTodayKey.current === todayKey;
    shownTodayKey.current = todayKey;
    setToday(current => (sameReader && current.status === 'ready' ? current : { status: 'loading' }));
    todayService.getToday(readerBucket).then(async stories => {
      const front = await todayService.getFrontPage(readerBucket);
      if (stale) return;
      setFrontPage(front);
      // Still spinning if the feed isn't done: there's another try coming.
      setToday(stories ? { status: 'ready', stories } : { status: feedComplete ? 'hidden' : 'loading' });
      await saveDeadlines((stories ?? []).map(({ item, deadline }) => ({ item, deadline })), readerBucket.region);
    });
    return () => {
      stale = true;
    };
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
  const applyPreferences = async () => {
    const preferences = await preferencesService.getPreferences();
    const bucket = preferencesService.getPreferenceBucket(preferences);
    setReaderBucket(bucket);
    setHiddenTeams(current => {
      const chosen = preferences.hiddenTeams ?? [];
      return current.join() === chosen.join() ? current : chosen;
    });
    if (loadedRegion.current !== null && loadedRegion.current !== bucket.region) {
      setSwitchingCity(true);
      setScrolledIn({});
      setNews([]);
      // Empty shows everything; the old city's list would hide the new city.
      setSelectedSources(new Set());
      setDefaultSources([]);
      loadNews(true, true);
    }
    return bucket;
  };

  useFocusEffect(
    useCallback(() => {
      notificationService.sync();
      applyPreferences().then(async bucket => {
        if (bucket.region === 'unspecified' && !(await AsyncStorage.getItem(CITY_ASKED_KEY))) setCityPicker('first-run');
      });
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])
  );

  const closeCityPicker = () => {
    setCityPicker('closed');
    AsyncStorage.setItem(CITY_ASKED_KEY, '1').catch(() => {});
  };

  const handlePickCity = async (region: Region) => {
    closeCityPicker();
    await preferencesService.updatePreference('location', region);
    notificationService.sync();
    await applyPreferences();
  };

  const listRef = useRef<FlatList<FeedRow>>(null);
  const sportsListRef = useRef<FlatList<FeedRow>>(null);
  const goingOutListRef = useRef<FlatList<any>>(null);
  const foodListRef = useRef<FlatList<any>>(null);
  const neighborhoodListRef = useRef<FlatList<any>>(null);
  const gamesListRef = useRef<FlatList<any>>(null);
  const savedListRef = useRef<FlatList<any>>(null);
  // The team whose score was tapped, until the sports page is scrolled to it.
  const seeking = useRef<string | null>(null);
  // Goes there a few times over, because rows only take their real heights
  // once they've been near the screen.
  const seekTeam = () => {
    const index = sportsRows.findIndex(row => row.type === 'header' && row.label === seeking.current);
    seeking.current = null;
    if (index < 0) return;
    for (const delay of [0, 100, 250, 500, 800]) {
      setTimeout(() => sportsListRef.current?.scrollToIndex({ index, animated: false }), delay);
    }
  };
  const handlePressScore = (team: string) => {
    seeking.current = team;
    if (inSports) seekTeam();
    else goTo('sports');
  };
  useEffect(() => {
    if (!inSports || !sportsOpened) return;
    const timer = setTimeout(seekTeam, 50);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inSports, sportsOpened]);
  const [scrolledIn, setScrolledIn] = useState<Partial<Record<SectionId, boolean>>>({});
  const scrolled = scrolledIn[section] ?? false;
  // Far apart, so a finger resting in between doesn't flip it back and forth.
  const handleScroll = (of: SectionId) => (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const setScrolled = (value: boolean) => setScrolledIn(now => ((now[of] ?? false) === value ? now : { ...now, [of]: value }));
    const y = event.nativeEvent.contentOffset.y;
    if (y > 60) setScrolled(true);
    else if (y < 10) setScrolled(false);
  };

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
    if (!readerBucket || item.team) {
      return null;
    }
    const teaser = computeRelevanceTeaser(item, readerBucket);
    // No need to repeat the city under the city's own section title.
    if (!teaser || localStories.includes(item)) {
      return null;
    }

    return (
      <Text style={[styles.teaserText, { color: Colors[colorScheme].accent, backgroundColor: Colors[colorScheme].accentSoft }]} numberOfLines={1}>
        Relevant to you: {teaser.label}
      </Text>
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
    return <ThemedText style={styles.leanTag}> · Source: {leanLabel}</ThemedText>;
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
      <TouchableOpacity style={[styles.comparisonRow, styles.rowWithGap]} onPress={tapped(() => handleShowComparison(item))}>
        <MaterialIcons name="compare-arrows" size={14} color={Colors[colorScheme].text} style={styles.comparisonIcon} />
        <Text style={styles.comparisonText}>
          See how {related.length} other {related.length === 1 ? 'outlet' : 'outlets'} covered this
        </Text>
      </TouchableOpacity>
    );
  };

  const handleIlluminate = async (item: NewsItem) => {
    // Sports are explained for the team, so nothing about the reader is used.
    const ownBucket = item.team ? NOTHING_SHARED : preferencesService.getPreferenceBucket(await preferencesService.getPreferences());
    const onPhone = await cacheService.getExplanation(item, ownBucket);
    const isOnPhone = !!(onPhone.fact && (onPhone.relevance || item.team));
    // Before the sheet opens: iOS can't show an alert over one mid-slide.
    if (!isOnPhone) await aiConsentService.askIfNeeded(ownBucket);
    const bucket = await aiConsentService.sharedBucket(ownBucket);

    setSelectedItem(item);
    setModalVisible(true);
    setIlluminateLoading(true);
    setExplanation(null);

    try {
      setExplanationBucket(bucket);
      const result = await aiService.explainNews(item, relatedArticlesIndex.get(item.id) ?? []);
      setExplanation(result);
      if (!result.sides && !result.noSides && !item.team) {
        aiService.getSides(item, relatedArticlesIndex.get(item.id) ?? []).then(extra => {
          // Unless the reader has moved on to something else.
          setExplanation(current => (current === result ? { ...result, ...extra } : current));
        });
      }
      if (result.deadline && result.level !== 'none') {
        saveDeadlines([{ item, deadline: result.deadline }], readerRegion);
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
      await stopBriefing();
      endSpeechAudio();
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

    try {
      const ownBucket = preferencesService.getPreferenceBucket(await preferencesService.getPreferences());
      await aiConsentService.askIfNeeded(ownBucket);
      setBriefingState('loading');
      const briefingStories = [...localStories.slice(0, BRIEFING_LOCAL_COUNT), ...topStories, ...moreStories].slice(0, BRIEFING_STORY_COUNT);
      const briefing = await briefingService.getBriefing(briefingStories, await aiConsentService.sharedBucket(ownBucket));

      await beginSpeechAudio();
      setBriefingState('speaking');
      await speakBriefing(briefing);
      endSpeechAudio();
      setBriefingState('idle');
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

  const renderRow = ({ item: row }: { item: FeedRow }) => {
    if (row.type === 'header') {
      if (row.team) return <TeamHeader team={row.team} scores={teamScores(row.team, games)} />;
      return (
        <View style={[styles.sectionHeader, { borderTopColor: Colors[colorScheme].text }]}>
          <ThemedText style={styles.sectionTitle} accessibilityRole="header">{row.label}</ThemedText>
        </View>
      );
    }
    const { item, isLead, tag } = row;
    return (
      <ThemedView style={[styles.card, isLead && styles.leadCard]}>
        {isLead && item.imageUrl && (
          <TouchableOpacity onPress={tapped(() => handleOpenArticle(item))} style={styles.leadImage}>
            <ArticleImage uri={item.imageUrl} variant="lead" />
          </TouchableOpacity>
        )}
        {tag && (
        <View style={styles.tag}>
          <Text style={styles.tagText}>{tag}</Text>
        </View>
      )}
      <TouchableOpacity style={styles.headlineRow} onPress={tapped(() => handleOpenArticle(item))}>
          <ThemedText
            numberOfLines={4}
            style={[styles.titleLink, isLead && styles.leadTitle]}
          >
            {item.title}
          </ThemedText>
          {!isLead && item.imageUrl && <ArticleImage uri={item.imageUrl} variant="thumb" />}
        </TouchableOpacity>
        <ThemedView style={styles.metadata}>
          <View style={styles.metaText}>
            <ThemedText style={styles.source} numberOfLines={1}>
              <Text style={styles.sourceName}>{item.source.name}</Text>
              {renderLeanTag(item)}
              {' · '}{formatRelativeTime(item.publishedAt)}
            </ThemedText>
            {renderRelevanceTeaser(item)}
          </View>
          <SaveButton item={storyToSave(item)} isSaved={savedItems.isSaved(item.url)} />
          {canIlluminate(item, relatedArticlesIndex.get(item.id)) && <IlluminateButton onPress={tapped(() => handleIlluminate(item))} />}
        </ThemedView>
        {renderEngagementStats(item)}
        {renderComparisonPill(item)}
      </ThemedView>
    );
  };

  const totalSources = rssSources.length + redditSources.length;
  // Some sources are off until chosen, so "filtered" means changed from that.
  const isFiltered = selectedSources.size !== defaultSources.length || defaultSources.some(source => !selectedSources.has(source));

  if (loading && cityPicker === 'closed') {
    return (
      <ThemedView style={styles.centered}>
        <BulbLoader />
      </ThemedView>
    );
  }

  const openWeather = () => router.push({ pathname: '/weather', params: { region: readerRegion } });

  // Pinned beside the tabs, which scroll under it: the live score, or the
  // date (and the city, when there's room).
  const datelineEnd =
    liveGames.length > 0 ? (
      <LiveScore games={liveGames} onPress={handlePressScore} />
    ) : (
      <View style={styles.datelineRow}>
        {hasWeather && <WeatherNow state={weather} onPress={openWeather} />}
        <ThemedText style={styles.datelineText} numberOfLines={1}>
        {sections.length > 2
          ? new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
          : sections.length > 1 && readerRegion !== 'unspecified'
          ? `${cityName(readerRegion as Region)} · ${new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}`
          : new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
        </ThemedText>
      </View>
    );

  return (
    <ThemedView style={styles.container} onTouchStart={flipHint.hide}>
      <View ref={pageRef} collapsable={false} style={[styles.container, { backgroundColor: Colors[colorScheme].background }]}>
      <ThemedView
        style={[
          styles.stickyHeader,
          { paddingTop: insets.top + 6, zIndex: filterMenuVisible ? 1001 : 1 },
        ]}
      >
        <ShrinkingLogo
          compact={scrolled}
          title={sections.find(({ id }) => id === section)?.masthead}
          onPressBulb={() => (inSports ? sportsListRef : inGoingOut ? goingOutListRef : inFood ? foodListRef : inNeighborhood ? neighborhoodListRef : inGames ? gamesListRef : inSaved ? savedListRef : listRef).current?.scrollToOffset({ offset: 0, animated: true })}
        />

        <View style={styles.headerButtons}>
          {filteredNews.length > 0 && onFront && (
            <TouchableOpacity
              style={[styles.headerButton, briefingState === 'speaking' && styles.hamburgerActive]}
              onPress={handleToggleBriefing}
              disabled={briefingState === 'loading'}
              accessibilityRole="button"
              accessibilityLabel={`${BRIEFING_LABEL[briefingState]}${briefingIsProOnly && briefingState === 'idle' ? ' · Pro' : ''}`}
            >
              <MaterialIcons
                name={BRIEFING_ICON[briefingState]}
                size={24}
                color={briefingState === 'speaking' ? OnAccent : Colors[colorScheme].text}
              />
            </TouchableOpacity>
          )}
          {onFront && <TouchableOpacity
            style={[styles.headerButton, isFiltered && styles.hamburgerActive]}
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
          </TouchableOpacity>}
          <TouchableOpacity
            style={styles.headerButton}
            onPress={() => router.push('/preferences')}
            accessibilityRole="button"
            accessibilityLabel="Preferences"
          >
            <MaterialIcons name="settings" size={24} color={Colors[colorScheme].text} />
          </TouchableOpacity>
        </View>
      </ThemedView>
      <View style={[styles.dateline, { borderColor: Colors[colorScheme].text }]}>
        {sections.length > 1 ? (
          <SectionTabs sections={sections} current={section} onSelect={goTo} />
        ) : (
          <ThemedText style={styles.datelineText}>{editionName(readerRegion)}</ThemedText>
        )}
        <View style={sections.length > 1 && styles.datelinePinned}>{datelineEnd}</View>
      </View>
      {/* The button is only an icon, so say what it's doing. */}
      {briefingState !== 'idle' && (
        <ThemedText style={styles.briefingStatus} accessibilityLiveRegion="polite">
          {BRIEFING_STATUS[briefingState]}
        </ThemedText>
      )}

      {savedAt && onFront && (
        <ThemedText style={styles.briefingStatus} accessibilityLiveRegion="polite">
          Couldn&apos;t refresh. Showing news saved {formatRelativeTime(savedAt)}.
        </ThemedText>
      )}

      <PageSwipe.Provider value={swipe}>
      <GestureDetector gesture={swipe}>
      <View style={styles.pages}>
      <View style={[styles.container, !onFront && styles.underneath]} pointerEvents={onFront ? 'auto' : 'none'} accessibilityElementsHidden={!onFront} importantForAccessibility={onFront ? 'auto' : 'no-hide-descendants'}>
      {switchingCity ? (
        <View style={styles.switchingCity} accessibilityLiveRegion="polite">
          <BulbLoader />
          <ThemedText style={styles.switchingCityText}>Getting the news for {cityName(readerRegion as Region)}...</ThemedText>
        </View>
      ) : (
      <FlatList
        ref={listRef}
        onScroll={handleScroll('front')}
        scrollEventThrottle={16}
        data={feedRows}
        ListHeaderComponent={
          filteredNews.length > 0 ? (
            <>
              {hasWeather && <WeatherWarning state={weather} onPress={openWeather} />}
              <TodayCard state={visibleToday} onPickCity={() => setCityPicker('open')} onOpenStory={story => handleIlluminate(story.item)} onRemove={story => removedToday.remove(story.item.id)} />
              {readerRegion !== 'unspecified' && <TeaserCard cityName={cityName(readerRegion)} teasers={aroundTown} onOpen={goTo} onOpenArticle={handleOpenArticle} />}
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
        renderItem={renderRow}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            {loading || refreshing ? null : news.length === 0 ? (
              <>
                <ThemedText style={styles.emptyText}>Couldn&apos;t load the news. Check your connection.</ThemedText>
                <TouchableOpacity onPress={onRefresh} style={styles.retry} accessibilityRole="button">
                  <Text style={styles.retryText}>Try again</Text>
                </TouchableOpacity>
              </>
            ) : (
              <ThemedText style={styles.emptyText}>
                No articles from selected sources.{'\n'}
                Try selecting more sources from the filter menu.
              </ThemedText>
            )}
          </View>
        }
      />
      )}

      </View>
      {sportsOpened && (
        <View style={[StyleSheet.absoluteFill, !inSports && styles.underneath]} pointerEvents={inSports ? 'auto' : 'none'} accessibilityElementsHidden={!inSports} importantForAccessibility={inSports ? 'auto' : 'no-hide-descendants'}>
          <FlatList
            ref={sportsListRef}
            testID="sports-list"
            ListHeaderComponent={<>{nationalGames(teamsFor(readerRegion, hiddenTeams), games).map(game => <NationalGame key={game.home} game={game} />)}</>}
            onScrollToIndexFailed={({ index, averageItemLength }) =>
              sportsListRef.current?.scrollToOffset({ offset: averageItemLength * index, animated: false })
            }
            data={sportsRows}
            onScroll={handleScroll('sports')}
            scrollEventThrottle={16}
            keyExtractor={row => row.key}
            renderItem={renderRow}
            refreshControl={<RefreshControl refreshing={sportsNews.refreshing} onRefresh={sportsNews.refresh} />}
            contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                {sportsNews.loading || sportsNews.refreshing ? (
                  <BulbLoader />
                ) : (
                  <>
                    <ThemedText style={styles.emptyText}>Couldn&apos;t load the sports news. Check your connection.</ThemedText>
                    <TouchableOpacity onPress={sportsNews.refresh} style={styles.retry} accessibilityRole="button">
                      <Text style={styles.retryText}>Try again</Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            }
          />
        </View>
      )}
      {goingOutOpened && (
        <View style={[StyleSheet.absoluteFill, !inGoingOut && styles.underneath]} pointerEvents={inGoingOut ? 'auto' : 'none'} accessibilityElementsHidden={!inGoingOut} importantForAccessibility={inGoingOut ? 'auto' : 'no-hide-descendants'}>
          <GoingOutPage
            state={goingOut}
            cityName={cityName(readerRegion as Region)}
            roundups={roundups}
            onOpenArticle={handleOpenArticle}
            listRef={goingOutListRef}
            onScroll={handleScroll('going-out')}
            bottomInset={insets.bottom}
          />
        </View>
      )}
      {neighborhoodOpened && nearby.home && (
        <View style={[StyleSheet.absoluteFill, !inNeighborhood && styles.underneath]} pointerEvents={inNeighborhood ? 'auto' : 'none'} accessibilityElementsHidden={!inNeighborhood} importantForAccessibility={inNeighborhood ? 'auto' : 'no-hide-descendants'}>
          <NeighborhoodPage
            home={nearby.home}
            news={filteredNews}
            food={food}
            goingOut={goingOut}
            onOpenArticle={handleOpenArticle}
            onIlluminate={handleIlluminate}
            related={relatedArticlesIndex}
            listRef={neighborhoodListRef}
            onScroll={handleScroll('neighborhood')}
            bottomInset={insets.bottom}
          />
        </View>
      )}
      {gamesOpened && (
        <View style={[StyleSheet.absoluteFill, !inGames && styles.underneath]} pointerEvents={inGames ? 'auto' : 'none'} accessibilityElementsHidden={!inGames} importantForAccessibility={inGames ? 'auto' : 'no-hide-descendants'}>
          <GamesPage listRef={gamesListRef} onScroll={handleScroll('games')} bottomInset={insets.bottom} />
        </View>
      )}
      {savedOpened && (
        <View style={[StyleSheet.absoluteFill, !inSaved && styles.underneath]} pointerEvents={inSaved ? 'auto' : 'none'} accessibilityElementsHidden={!inSaved} importantForAccessibility={inSaved ? 'auto' : 'no-hide-descendants'}>
          <SavedPage items={savedItems.items} onOpenArticle={handleOpenArticle} listRef={savedListRef} onScroll={handleScroll('saved')} bottomInset={insets.bottom} />
        </View>
      )}
      {foodOpened && (
        <View style={[StyleSheet.absoluteFill, !inFood && styles.underneath]} pointerEvents={inFood ? 'auto' : 'none'} accessibilityElementsHidden={!inFood} importantForAccessibility={inFood ? 'auto' : 'no-hide-descendants'}>
          <FoodPage
            nearby={nearby}
            patio={weather.status === 'ready' ? patioWeather(weather.forecast) : null}
            state={food}
            cityName={cityName(readerRegion as Region)}
            onOpenArticle={handleOpenArticle}
            listRef={foodListRef}
            onScroll={handleScroll('food')}
            bottomInset={insets.bottom}
          />
        </View>
      )}
      </View>
      </GestureDetector>
      </PageSwipe.Provider>
      </View>

      {flipHint.visible && (
        <FlipHint
          paper={colorScheme === 'dark' ? '#3A3D40' : '#E4E0D3'}
          under={Colors[colorScheme].background}
          bottomInset={insets.bottom}
        />
      )}

      {flip && (
        <PageFlip
          key={flip.to}
          pictures={flip.pictures}
          direction={flip.direction}
          hand={flip.hand}
          width={page.width}
          height={page.height}
          paper={colorScheme === 'dark' ? '#26282A' : '#E9E6DC'}
          onStart={onFlipStart}
          onEnd={onFlipEnd}
        />
      )}

      <IlluminateModal
        visible={modalVisible}
        onClose={handleCloseModal}
        title={selectedItem?.title || ''}
        sourceName={selectedItem?.source.name}
        url={selectedItem?.url}
        loading={illuminateLoading}
        explanation={explanation ?? undefined}
        bucket={selectedItem?.team ? undefined : explanationBucket ?? undefined}
        team={selectedItem?.team}
        onFlag={handleFlag}
        onRetry={selectedItem ? () => handleIlluminate(selectedItem) : undefined}
        onOpenArticle={selectedItem ? () => handleOpenArticle(selectedItem) : undefined}
        onPeekLens={selectedItem && !selectedItem.team ? (lensBucket) => aiService.peekRelevance(selectedItem, lensBucket, relatedArticlesIndex.get(selectedItem.id) ?? []) : undefined}
        onUpgrade={() => {
          handleCloseModal();
          setTimeout(() => openPaywall('pro_feature'), MODAL_HANDOFF_DELAY_MS);
        }}
      />

      <CityPicker
        visible={cityPicker !== 'closed'}
        firstRun={cityPicker === 'first-run'}
        selected={readerRegion === 'unspecified' ? undefined : readerRegion}
        onPick={handlePickCity}
        onClose={closeCityPicker}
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
  pages: {
    flex: 1,
  },
  // Still there, to come back to, but out of sight.
  underneath: {
    opacity: 0,
    zIndex: -1,
  },
  tag: {
    alignSelf: 'flex-start',
    backgroundColor: AccentColor,
    paddingHorizontal: 6,
    paddingVertical: 1,
    marginBottom: 5,
  },
  tagText: {
    color: OnAccent,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '700',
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
    paddingHorizontal: 16,
    paddingBottom: 2,
  },
  headerButtons: {
    flexDirection: 'row',
    // Lines the last icon up with the rules below.
    marginRight: -8,
  },
  hamburgerActive: {
    backgroundColor: AccentColor,
  },
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  briefingStatus: {
    fontSize: 13,
    lineHeight: 18,
    marginHorizontal: 16,
    marginTop: 8,
  },
  dateline: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 30,
    marginHorizontal: 16,
    borderTopWidth: 1,
    borderBottomWidth: 1,
  },
  datelineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  datelinePinned: {
    flexShrink: 0,
    paddingLeft: 10,
    marginLeft: 4,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: Divider,
  },
  datelineText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  switchingCity: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingBottom: 80,
  },
  switchingCityText: {
    fontSize: 15,
  },
  sectionHeader: {
    borderTopWidth: 3,
    marginHorizontal: 16,
    marginTop: 22,
    paddingTop: 10,
    paddingBottom: 8,
  },
  sectionTitle: {
    fontFamily: HeadlineFont,
    fontSize: 21,
    lineHeight: 28,
    letterSpacing: -0.5,
  },
  card: {
    marginHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Divider,
  },
  leadCard: {
    paddingTop: 0,
  },
  leadImage: {
    marginHorizontal: -16,
  },
  headlineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
  },
  titleLink: {
    flex: 1,
    fontFamily: HeadlineFont,
    fontSize: 18,
    lineHeight: 23,
    letterSpacing: -0.4,
  },
  leadTitle: {
    fontSize: 27,
    lineHeight: 33,
    letterSpacing: -0.9,
  },
  metadata: {
    minHeight: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  // Two lines fit beside the Illuminate button, so the relevance tag
  // doesn't make a story taller.
  metaText: {
    flex: 1,
    alignItems: 'flex-start',
  },
  sourceName: {
    fontWeight: '700',
  },
  source: {
    fontSize: 11,
    lineHeight: 15,
    opacity: 0.65,
  },
  leanTag: {
    fontSize: 11,
    lineHeight: 15,
  },
  teaserText: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '600',
    paddingHorizontal: 4,
    borderRadius: 3,
    overflow: 'hidden',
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
    marginTop: 8,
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
  retry: {
    backgroundColor: AccentColor,
    borderRadius: 24,
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 28,
    marginTop: 20,
  },
  retryText: {
    color: OnAccent,
    fontSize: 16,
    fontWeight: '600',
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
