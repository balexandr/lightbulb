import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, Linking, RefreshControl, StyleSheet } from 'react-native';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { router } from 'expo-router';
import * as Speech from 'expo-speech';

import { AccentColor } from '@/constants/theme';
import { aiConsentService } from '@/services/aiConsentService';
import { aiService } from '@/services/aiService';
import { briefingService } from '@/services/briefingService';
import { cacheService } from '@/services/cacheService';
import { crossLeanService } from '@/services/crossLeanService';
import { engagementService } from '@/services/engagementService';
import { newsService } from '@/services/newsService';
import { preferencesService } from '@/services/preferencesService';
import { sportsService } from '@/services/sportsService';
import { todayService } from '@/services/todayService';
import { NewsItem } from '@/types/news';

import HomeScreen from '@/app/index';

// The screen re-reads preferences on focus; outside a navigator, run that
// once on mount like the real first focus.
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, []),
}));

jest.mock('@/services/newsService', () => ({
  newsService: {
    fetchAllNews: jest.fn(),
    clearCache: jest.fn(),
  },
}));

jest.mock('@/services/aiService', () => ({
  aiService: {
    explainNews: jest.fn(),
    getSides: jest.fn(() => Promise.resolve({})),
  },
}));

jest.mock('@/services/cacheService', () => ({
  cacheService: {
    getExplanation: jest.fn(),
  },
}));

jest.mock('@/services/briefingService', () => ({
  briefingService: {
    getBriefing: jest.fn(),
  },
}));

jest.mock('@/services/notificationService', () => ({
  notificationService: { sync: jest.fn(), isSupported: () => true },
}));

jest.mock('@/services/todayService', () => ({
  todayService: { getToday: jest.fn(), getFrontPage: jest.fn() },
}));

jest.mock('@/services/engagementService', () => ({
  engagementService: {
    getEngagementScores: jest.fn(),
    recordIlluminateSession: jest.fn(),
  },
}));

jest.mock('@/services/crossLeanService', () => ({
  crossLeanService: { recordOpen: jest.fn() },
}));

jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn(() => Promise.reject(new Error('no picture'))) }));

jest.mock('@/services/sportsService', () => ({
  sportsService: { getNews: jest.fn(() => Promise.resolve([])) },
}));

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
}));

const mockNewsService = newsService as jest.Mocked<typeof newsService>;
const mockAiService = aiService as jest.Mocked<typeof aiService>;
const mockCacheService = cacheService as jest.Mocked<typeof cacheService>;
const mockBriefingService = briefingService as jest.Mocked<typeof briefingService>;
const mockEngagementService = engagementService as jest.Mocked<typeof engagementService>;
const mockCrossLeanService = crossLeanService as jest.Mocked<typeof crossLeanService>;
const mockSpeech = Speech as jest.Mocked<typeof Speech>;

function makeItem(overrides: Partial<NewsItem> = {}): NewsItem {
  return {
    id: 'item-1',
    title: 'A big headline',
    url: 'https://example.com/story',
    source: { name: 'BBC', type: 'rss' },
    publishedAt: new Date('2024-01-01'),
    // Long enough to be worth illuminating.
    description: 'x'.repeat(250),
    ...overrides,
  };
}

describe('HomeScreen', () => {
  beforeEach(() => {
    mockNewsService.clearCache.mockResolvedValue();
    (todayService.getToday as jest.Mock).mockResolvedValue(null);
    (todayService.getFrontPage as jest.Mock).mockResolvedValue([]);
    mockCacheService.getExplanation.mockResolvedValue({ fact: null, relevance: null });
    mockEngagementService.getEngagementScores.mockResolvedValue({});
    mockEngagementService.recordIlluminateSession.mockResolvedValue();
    mockCrossLeanService.recordOpen.mockResolvedValue();
    jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
    jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as any);
  });

  afterEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
  });

  describe('what affects you today', () => {
    const cityItem = () => makeItem({ id: 'k', title: 'Gas bills may rise', source: { name: 'KJZZ', type: 'rss' }, publishedAt: new Date() });

    it('asks for a city when none is set', async () => {
      mockNewsService.fetchAllNews.mockResolvedValue([makeItem()]);
      render(<HomeScreen />);
      await screen.findByText('Choose city');
      // Asked up front the first time, and never again once skipped.
      fireEvent.press(await screen.findByText('Skip'));
      expect(await AsyncStorage.getItem('@lightbulb_city_asked')).toBe('1');
      fireEvent.press(screen.getByText('Choose city'));
      fireEvent.press(screen.getByRole('radio', { name: 'Phoenix' }));
      await waitFor(() => expect(mockNewsService.fetchAllNews).toHaveBeenLastCalledWith(undefined, expect.any(Function), 'phoenix'));
    });

    it('shows what it found, and a tap explains that story', async () => {
      await preferencesService.savePreferences({ location: 'phoenix' });
      const item = cityItem();
      mockNewsService.fetchAllNews.mockResolvedValue([item]);
      mockAiService.explainNews.mockResolvedValue({ summary: 'A fact.', impact: 'Your bill may rise.' });
      (todayService.getToday as jest.Mock).mockResolvedValue([{ item, impact: 'Your gas bill could rise 10.4%.' }]);
      render(<HomeScreen />);
      await aiConsentService.set('allowed');
      fireEvent.press(await screen.findByText('Your gas bill could rise 10.4%.'));
      await waitFor(() => expect(mockAiService.explainNews).toHaveBeenCalledWith(item, []));
    });

    it("removes a story the reader says doesn't affect them, and remembers", async () => {
      await preferencesService.savePreferences({ location: 'phoenix' });
      const item = cityItem();
      mockNewsService.fetchAllNews.mockResolvedValue([item]);
      (todayService.getToday as jest.Mock).mockResolvedValue([{ item, impact: 'Your gas bill could rise 10.4%.' }]);
      const first = render(<HomeScreen />);
      fireEvent.press(await screen.findByLabelText(`Remove: ${item.title}`));
      expect(await screen.findByText('Nothing big for you so far today.')).toBeTruthy();
      await waitFor(async () => expect(await AsyncStorage.getItem('@lightbulb_today_removed')).toContain(item.id));
      first.unmount();

      render(<HomeScreen />);
      expect(await screen.findByText('Nothing big for you so far today.')).toBeTruthy();
      expect(screen.queryByText('Your gas bill could rise 10.4%.')).toBeNull();
    });

    it('spins while it loads, without waiting for the whole feed', async () => {
      await preferencesService.savePreferences({ location: 'phoenix' });
      mockNewsService.fetchAllNews.mockImplementation((_config, onProgress) => {
        onProgress?.([cityItem()]);
        return new Promise(() => {});
      });
      let answer: (stories: any) => void = () => {};
      (todayService.getToday as jest.Mock).mockReturnValue(new Promise(resolve => (answer = resolve)));
      render(<HomeScreen />);
      expect(await screen.findByText(/Reading today's stories/)).toBeTruthy();
      answer([{ item: cityItem(), impact: 'Your gas bill could rise 10.4%.' }]);
      expect(await screen.findByText('Your gas bill could rise 10.4%.')).toBeTruthy();
    });

    it('says so when nothing does, and hides when it could not tell', async () => {
      await preferencesService.savePreferences({ location: 'phoenix' });
      mockNewsService.fetchAllNews.mockResolvedValue([cityItem()]);
      (todayService.getToday as jest.Mock).mockResolvedValue([]);
      const first = render(<HomeScreen />);
      expect(await screen.findByText('Nothing big for you so far today.')).toBeTruthy();
      first.unmount();

      (todayService.getToday as jest.Mock).mockResolvedValue(null);
      render(<HomeScreen />);
      await waitFor(() => expect(screen.getByText('Gas bills may rise')).toBeTruthy());
      await waitFor(() => expect(screen.queryByText('What affects you today')).toBeNull());
    });
  });

  it('shows a loading indicator, then the fetched articles', async () => {
    mockNewsService.fetchAllNews.mockResolvedValue([makeItem()]);

    render(<HomeScreen />);

    await waitFor(() => expect(screen.getByText('A big headline')).toBeTruthy());
    expect(screen.getByText(/BBC/)).toBeTruthy();
  });

  it('shows a relative publish time alongside the source', async () => {
    mockNewsService.fetchAllNews.mockResolvedValue([makeItem()]);

    render(<HomeScreen />);

    // Fixture publishedAt is 2024-01-01 - long enough ago that this reads
    // as an absolute date rather than "Xh/Xd ago". Matched loosely since
    // toLocaleDateString can land on Dec 31 or Jan 1 depending on the test
    // runner's timezone.
    await waitFor(() => expect(screen.getByText(/, 202[34]$/)).toBeTruthy());
  });

  it('gives the first (lead) story a larger headline than the rest of the feed', async () => {
    mockNewsService.fetchAllNews.mockResolvedValue([
      makeItem({ id: 'a', title: 'Lead story headline' }),
      makeItem({ id: 'b', title: 'Second story headline', url: 'https://example.com/second' }),
    ]);

    render(<HomeScreen />);
    await waitFor(() => screen.getByText('Second story headline'));

    // Later entries in a React Native style array override earlier ones for
    // the same key, so merge in array order rather than taking the first match.
    const mergedStyle = (style: unknown) =>
      Object.assign({}, ...[style].flat(Infinity).filter(Boolean));

    const leadFontSize = mergedStyle(screen.getByText('Lead story headline').props.style).fontSize;
    const secondFontSize = mergedStyle(screen.getByText('Second story headline').props.style).fontSize;
    expect(leadFontSize).toBeGreaterThan(secondFontSize);
  });

  it('renders a fast source\'s articles immediately, before a slower source resolves', async () => {
    const fastItem = makeItem({ id: 'fast', title: 'Fast source headline', source: { name: 'BBC', type: 'rss' } });
    const slowItem = makeItem({ id: 'slow', title: 'Slow source headline', source: { name: 'NPR', type: 'rss' }, url: 'https://example.com/slow' });

    let resolveSlow: (value: typeof slowItem[]) => void;
    const slowPromise = new Promise<typeof slowItem[]>(resolve => {
      resolveSlow = resolve;
    });

    mockNewsService.fetchAllNews.mockImplementation(async (_config, onProgress) => {
      onProgress?.([fastItem]);
      const rest = await slowPromise;
      const combined = [fastItem, ...rest];
      onProgress?.(combined);
      return combined;
    });

    render(<HomeScreen />);

    await waitFor(() => expect(screen.getByText('Fast source headline')).toBeTruthy());
    expect(screen.queryByText('Slow source headline')).toBeNull();

    resolveSlow!([slowItem]);
    await waitFor(() => expect(screen.getByText('Slow source headline')).toBeTruthy());
  });

  it('shows the empty state copy when no articles come back', async () => {
    mockNewsService.fetchAllNews.mockResolvedValue([]);

    render(<HomeScreen />);

    await waitFor(() => expect(screen.getByText(/Couldn't load the news/)).toBeTruthy());
  });

  it('opens the article URL when a headline is tapped', async () => {
    mockNewsService.fetchAllNews.mockResolvedValue([makeItem()]);
    render(<HomeScreen />);
    await waitFor(() => screen.getByText('A big headline'));

    fireEvent.press(screen.getByText('A big headline'));

    await waitFor(() => expect(Linking.openURL).toHaveBeenCalledWith('https://example.com/story'));
  });

  it('has no Illuminate button on a story with too little to explain', async () => {
    mockNewsService.fetchAllNews.mockResolvedValue([makeItem({ description: 'Short.' })]);

    render(<HomeScreen />);
    await waitFor(() => screen.getByText('A big headline'));

    expect(screen.queryByText('Illuminate')).toBeNull();
  });

  it('opens the Illuminate modal and shows the AI explanation for the tapped article', async () => {
    mockNewsService.fetchAllNews.mockResolvedValue([makeItem()]);
    mockAiService.explainNews.mockResolvedValue({
      summary: 'The summary.',
      impact: 'The impact.',
    });

    render(<HomeScreen />);
    await waitFor(() => screen.getByText('A big headline'));

    fireEvent.press(screen.getByText('Illuminate'));

    await waitFor(() => expect(screen.getByText('The summary.')).toBeTruthy());
    expect(mockAiService.explainNews).toHaveBeenCalledWith(expect.objectContaining({ id: 'item-1' }), []);
  });

  it('shows which preference bucket shaped the explanation in "show your work"', async () => {
    await preferencesService.savePreferences({ ageRange: '25-34', politicalStandpoint: 'progressive' });
    await aiConsentService.set('allowed');
    mockNewsService.fetchAllNews.mockResolvedValue([makeItem()]);
    mockAiService.explainNews.mockResolvedValue({
      summary: 'The summary.',
      impact: 'The impact.',
    });

    render(<HomeScreen />);
    await waitFor(() => screen.getByText('A big headline'));

    fireEvent.press(screen.getByText('Illuminate'));

    await waitFor(() => expect(screen.getByText('Shown because: age 25-34, progressive-leaning.')).toBeTruthy());
  });

  it('shows the explanation first and adds the sides when they arrive', async () => {
    let sendSides = (_extra: any) => {};
    (aiService.getSides as jest.Mock).mockReturnValueOnce(new Promise(resolve => { sendSides = resolve; }));
    mockNewsService.fetchAllNews.mockResolvedValue([makeItem()]);
    mockAiService.explainNews.mockResolvedValue({ summary: 'The summary.', impact: 'The impact.' });

    render(<HomeScreen />);
    await waitFor(() => screen.getByText('A big headline'));
    fireEvent.press(screen.getByText('Illuminate'));
    await waitFor(() => screen.getByText('The summary.'));
    expect(screen.queryByText('Supporters')).toBeNull();

    sendSides({ sides: [{ group: 'Supporters', position: 'It helps.' }] });
    await waitFor(() => screen.getByText('Supporters'));
  });

  it('opens Preferences from the gear', async () => {
    mockNewsService.fetchAllNews.mockResolvedValue([makeItem()]);
    render(<HomeScreen />);
    fireEvent.press(await screen.findByLabelText('Preferences'));
    expect(router.push).toHaveBeenCalledWith('/preferences');
  });

  it('asks before sending preferences to the AI, and a no keeps them out', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => buttons?.[0].onPress?.());
    await preferencesService.savePreferences({ ageRange: '25-34' });
    mockNewsService.fetchAllNews.mockResolvedValue([makeItem()]);
    mockAiService.explainNews.mockResolvedValue({ summary: 'The summary.', impact: 'The impact.' });

    render(<HomeScreen />);
    await waitFor(() => screen.getByText('A big headline'));
    fireEvent.press(screen.getByText('Illuminate'));

    await waitFor(() => screen.getByText('The summary.'));
    expect(alert).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/none of your preferences were used/)).toBeTruthy();
    alert.mockRestore();
  });

  describe('engagement tracking and ranking (§18.2)', () => {
    it('records a full read when the explanation stays open past the threshold', async () => {
      const realNow = Date.now;
      mockNewsService.fetchAllNews.mockResolvedValue([makeItem()]);
      mockAiService.explainNews.mockResolvedValue({
        summary: 'The summary.',
        impact: 'The impact.',
      });

      Date.now = () => 1_000_000;
      render(<HomeScreen />);
      await waitFor(() => screen.getByText('A big headline'));

      fireEvent.press(screen.getByText('Illuminate'));
      await waitFor(() => screen.getByText('The summary.'));

      Date.now = () => 1_000_000 + 9_000; // 9s dwell, past the 8s "full read" threshold
      fireEvent.press(screen.UNSAFE_getByProps({ name: 'close' }).parent);

      await waitFor(() =>
        expect(mockEngagementService.recordIlluminateSession).toHaveBeenCalledWith('BBC', 9_000)
      );
      Date.now = realNow;
    });

    it('records a quick dismissal when the explanation closes almost immediately', async () => {
      const realNow = Date.now;
      mockNewsService.fetchAllNews.mockResolvedValue([makeItem()]);
      mockAiService.explainNews.mockResolvedValue({
        summary: 'The summary.',
        impact: 'The impact.',
      });

      Date.now = () => 1_000_000;
      render(<HomeScreen />);
      await waitFor(() => screen.getByText('A big headline'));

      fireEvent.press(screen.getByText('Illuminate'));
      await waitFor(() => screen.getByText('The summary.'));

      Date.now = () => 1_000_000 + 500; // 0.5s dwell
      fireEvent.press(screen.UNSAFE_getByProps({ name: 'close' }).parent);

      await waitFor(() =>
        expect(mockEngagementService.recordIlluminateSession).toHaveBeenCalledWith('BBC', 500)
      );
      Date.now = realNow;
    });

    it('re-ranks the feed using tracked engagement scores', async () => {
      mockEngagementService.getEngagementScores.mockResolvedValue({ NPR: 1 });
      mockNewsService.fetchAllNews.mockResolvedValue([
        makeItem({ id: 'a', title: 'Story A', source: { name: 'CBC', type: 'rss' } }),
        makeItem({ id: 'b', title: 'Story B', source: { name: 'CBC', type: 'rss' } }),
        makeItem({ id: 'c', title: 'Story C', source: { name: 'CBC', type: 'rss' } }),
        makeItem({ id: 'd', title: 'Story D', source: { name: 'CBC', type: 'rss' } }),
        makeItem({ id: 'e', title: 'Story E (NPR)', source: { name: 'NPR', type: 'rss' }, url: 'https://example.com/npr' }),
      ]);

      render(<HomeScreen />);
      await waitFor(() => screen.getByText('Story E (NPR)'));

      const titles = screen.getAllByText(/^Story [A-E]/).map(node => node.props.children);
      // A fully-engaged NPR item started last (index 4) should move up.
      expect(titles.indexOf('Story E (NPR)')).toBeLessThan(4);
    });
  });

  it('filters out a source once it is unchecked in the filter menu', async () => {
    mockNewsService.fetchAllNews.mockResolvedValue([
      makeItem({ id: 'bbc-item', title: 'BBC story', source: { name: 'BBC', type: 'rss' } }),
      makeItem({ id: 'npr-item', title: 'NPR story', source: { name: 'NPR', type: 'rss' }, url: 'https://example.com/npr' }),
    ]);

    render(<HomeScreen />);
    await waitFor(() => screen.getByText('BBC story'));
    expect(screen.getByText('NPR story')).toBeTruthy();

    fireEvent.press(screen.UNSAFE_getByProps({ name: 'filter-list' }).parent);
    const nprMatches = screen.getAllByText('NPR');
    fireEvent.press(nprMatches[nprMatches.length - 1]);

    await waitFor(() => expect(screen.queryByText('NPR story')).toBeNull());
    expect(screen.getByText('BBC story')).toBeTruthy();
  });

  describe('filter indicator', () => {
    it('colors the filter icon when not every source is selected, with no separate badge', async () => {
      mockNewsService.fetchAllNews.mockResolvedValue([
        makeItem({ id: 'bbc-item', title: 'BBC story', source: { name: 'BBC', type: 'rss' } }),
        makeItem({ id: 'npr-item', title: 'NPR story', source: { name: 'NPR', type: 'rss' }, url: 'https://example.com/npr' }),
      ]);

      render(<HomeScreen />);
      await waitFor(() => screen.getByText('BBC story'));

      fireEvent.press(screen.UNSAFE_getByProps({ name: 'filter-list' }).parent);
      const nprMatches = screen.getAllByText('NPR');
      fireEvent.press(nprMatches[nprMatches.length - 1]);
      fireEvent.press(screen.getByText('Apply Filter'));

      await waitFor(() => {
        const button = screen.getByLabelText(/Open source filters\./);
        expect(StyleSheet.flatten(button.props.style).backgroundColor).toBe(AccentColor);
      });
      // No notification-style count badge - just the colored icon itself.
      expect(screen.queryByText('1')).toBeNull();
    });

    it('leaves the icon in its normal color when every source is selected', async () => {
      mockNewsService.fetchAllNews.mockResolvedValue([
        makeItem({ id: 'bbc-item', title: 'BBC story', source: { name: 'BBC', type: 'rss' } }),
      ]);

      render(<HomeScreen />);
      await waitFor(() => screen.getByText('BBC story'));

      const button = screen.getByLabelText('Open source filters');
      expect(StyleSheet.flatten(button.props.style).backgroundColor).not.toBe(AccentColor);
    });

    it('describes the selection count in the accessibility label even without a visible number', async () => {
      mockNewsService.fetchAllNews.mockResolvedValue([
        makeItem({ id: 'bbc-item', title: 'BBC story', source: { name: 'BBC', type: 'rss' } }),
        makeItem({ id: 'npr-item', title: 'NPR story', source: { name: 'NPR', type: 'rss' }, url: 'https://example.com/npr' }),
      ]);

      render(<HomeScreen />);
      await waitFor(() => screen.getByText('BBC story'));
      fireEvent.press(screen.UNSAFE_getByProps({ name: 'filter-list' }).parent);
      const nprMatches = screen.getAllByText('NPR');
      fireEvent.press(nprMatches[nprMatches.length - 1]);
      fireEvent.press(screen.getByText('Apply Filter'));

      await waitFor(() =>
        expect(screen.getByLabelText('Open source filters. 1 of 2 sources selected.')).toBeTruthy()
      );
    });
  });

  describe('cross-lean open tracking (§17.7)', () => {
    it('records an open when the source has a different lean than the reader\'s stance', async () => {
      await preferencesService.savePreferences({ politicalStandpoint: 'progressive' });
      mockNewsService.fetchAllNews.mockResolvedValue([
        makeItem({ source: { name: 'NYTimes', type: 'rss' } }),
      ]);

      render(<HomeScreen />);
      await waitFor(() => screen.getByText('A big headline'));
      fireEvent.press(screen.getByText('A big headline'));

      await waitFor(() =>
        expect(mockCrossLeanService.recordOpen).toHaveBeenCalledWith('progressive', 'NYTimes', 'left-leaning')
      );
    });

    it('does not record an open for a source with no RSS_FEEDS entry (e.g. Reddit)', async () => {
      await preferencesService.savePreferences({ politicalStandpoint: 'conservative' });
      mockNewsService.fetchAllNews.mockResolvedValue([
        makeItem({ source: { name: 'r/worldnews', type: 'reddit' } }),
      ]);

      render(<HomeScreen />);
      await waitFor(() => screen.getByText('A big headline'));
      fireEvent.press(screen.getByText('A big headline'));

      await waitFor(() => expect(Linking.openURL).toHaveBeenCalled());
      expect(mockCrossLeanService.recordOpen).not.toHaveBeenCalled();
    });
  });

  describe('hyperlocal default selection (§17.4)', () => {
    it('does not default-select a local source for a reader with no matching region', async () => {
      mockNewsService.fetchAllNews.mockResolvedValue([
        makeItem({ id: 'bbc-item', title: 'BBC story', source: { name: 'BBC', type: 'rss' } }),
        makeItem({ id: 'whyy-item', title: 'WHYY story', source: { name: 'WHYY', type: 'rss' }, url: 'https://example.com/whyy' }),
      ]);

      render(<HomeScreen />);
      await waitFor(() => screen.getByText('BBC story'));

      expect(screen.queryByText('WHYY story')).toBeNull();
    });

    it('default-selects a matching local source for a reader in that region', async () => {
      await preferencesService.savePreferences({ location: 'philadelphia' });
      mockNewsService.fetchAllNews.mockResolvedValue([
        makeItem({ id: 'bbc-item', title: 'BBC story', source: { name: 'BBC', type: 'rss' } }),
        makeItem({ id: 'whyy-item', title: 'WHYY story', source: { name: 'WHYY', type: 'rss' }, url: 'https://example.com/whyy' }),
      ]);

      render(<HomeScreen />);
      await waitFor(() => screen.getByText('BBC story'));

      expect(screen.getByText('WHYY story')).toBeTruthy();
    });

    it('fetches for the reader\'s city, so only that city\'s local outlets are downloaded', async () => {
      await preferencesService.savePreferences({ location: 'kansas-city' });
      mockNewsService.fetchAllNews.mockResolvedValue([makeItem({ title: 'BBC story' })]);

      render(<HomeScreen />);
      await waitFor(() => screen.getByText('BBC story'));

      expect(mockNewsService.fetchAllNews).toHaveBeenCalledWith(undefined, expect.any(Function), 'kansas-city');
    });

    it('generalizes to a different hyperlocal city, without cross-matching another city\'s source', async () => {
      await preferencesService.savePreferences({ location: 'new-york' });
      mockNewsService.fetchAllNews.mockResolvedValue([
        makeItem({ id: 'whyy-item', title: 'WHYY story', source: { name: 'WHYY', type: 'rss' }, url: 'https://example.com/whyy' }),
        makeItem({ id: 'gothamist-item', title: 'Gothamist story', source: { name: 'Gothamist', type: 'rss' }, url: 'https://example.com/gothamist' }),
      ]);

      render(<HomeScreen />);
      await waitFor(() => screen.getByText('Gothamist story'));

      // The NYC reader gets Gothamist by default, but not Philadelphia's WHYY.
      expect(screen.queryByText('WHYY story')).toBeNull();
    });
  });

  it('shows a spinner for a new city, not the old city\'s news, then the new city\'s as soon as it starts coming in', async () => {
    const gothamist = makeItem({ id: 'g', title: 'Gothamist story', source: { name: 'Gothamist', type: 'rss' }, url: 'https://example.com/g' });
    mockNewsService.fetchAllNews.mockResolvedValueOnce([makeItem({ title: 'Old story', source: { name: 'BBC', type: 'rss' } })]);
    await preferencesService.savePreferences({});
    await AsyncStorage.setItem('@lightbulb_city_asked', '1');
    render(<HomeScreen />);
    await waitFor(() => screen.getByText('Choose city'));
    expect(screen.getByText('Old story')).toBeTruthy();

    let partial: any;
    let finish: any;
    mockNewsService.fetchAllNews.mockImplementationOnce((_filter: any, onPartial: any) => {
      partial = onPartial;
      return new Promise(resolve => { finish = resolve; });
    });
    fireEvent.press(screen.getByText('Choose city'));
    fireEvent.press(await screen.findByText('New York City'));
    await waitFor(() => screen.getByText('Getting the news for New York City...'));
    expect(screen.queryByText('Old story')).toBeNull();

    act(() => partial([gothamist]));
    await waitFor(() => screen.getByText('Gothamist story'));
    expect(screen.queryByText('Getting the news for New York City...')).toBeNull();
    await act(async () => finish([gothamist]));
  });

  describe('source lean indicator (§16.3 #6)', () => {
    it('shows the source\'s self-assessed lean label on the card', async () => {
      mockNewsService.fetchAllNews.mockResolvedValue([
        makeItem({ source: { name: 'NYTimes', type: 'rss' } }),
      ]);

      render(<HomeScreen />);

      // "Source: X", not just "X" - this describes the outlet, not this
      // specific article (a neutral story from a left-leaning-tagged
      // outlet still gets this label, so it must say what it's about).
      await waitFor(() => expect(screen.getByText(/Source: Left-leaning/)).toBeTruthy());
    });

    it('omits the badge for a source tagged not-applicable (e.g. tech trade press)', async () => {
      mockNewsService.fetchAllNews.mockResolvedValue([
        makeItem({ source: { name: 'TechCrunch', type: 'rss' } }),
      ]);

      render(<HomeScreen />);
      await waitFor(() => screen.getByText('A big headline'));

      expect(screen.queryByText(/leaning/)).toBeNull();
      expect(screen.queryByText('• Center')).toBeNull();
    });

    it('omits the badge for a source with no RSS_FEEDS entry (e.g. Reddit)', async () => {
      mockNewsService.fetchAllNews.mockResolvedValue([
        makeItem({ source: { name: 'r/worldnews', type: 'reddit' } }),
      ]);

      render(<HomeScreen />);
      await waitFor(() => screen.getByText('A big headline'));

      expect(screen.queryByText(/leaning/)).toBeNull();
      expect(screen.queryByText('• Center')).toBeNull();
    });
  });

  describe('relevance teaser (§17.1)', () => {
    it('shows a region teaser on a hyperlocal card matching the reader\'s region', async () => {
      await preferencesService.savePreferences({ location: 'philadelphia' });
      mockNewsService.fetchAllNews.mockResolvedValue([
        makeItem({ id: 'whyy-item', title: 'WHYY story', source: { name: 'WHYY', type: 'rss' }, url: 'https://example.com/whyy' }),
      ]);

      render(<HomeScreen />);

      await waitFor(() => expect(screen.getByText('Relevant to you: Philadelphia')).toBeTruthy());
    });

    it('shows a topic teaser on a matching headline for the reader\'s age bucket', async () => {
      await preferencesService.savePreferences({ ageRange: '65+' });
      mockNewsService.fetchAllNews.mockResolvedValue([
        makeItem({ title: 'Social Security cost-of-living increase announced' }),
      ]);

      render(<HomeScreen />);

      await waitFor(() => expect(screen.getByText('Relevant to you: retirement')).toBeTruthy());
    });

    it('shows no teaser when the reader has no matching preferences', async () => {
      mockNewsService.fetchAllNews.mockResolvedValue([makeItem()]);

      render(<HomeScreen />);
      await waitFor(() => screen.getByText('A big headline'));

      expect(screen.queryByText(/Relevant to you:/)).toBeNull();
    });
  });

  it('shows a coverage comparison pill only for articles with a clustered match, and opens the comparison modal', async () => {
    mockNewsService.fetchAllNews.mockResolvedValue([
      makeItem({
        id: 'bbc-item',
        title: 'Senate passes sweeping climate legislation',
        source: { name: 'BBC', type: 'rss' },
      }),
      makeItem({
        id: 'npr-item',
        title: 'Senate passes sweeping climate legislation bill',
        source: { name: 'NPR', type: 'rss' },
        url: 'https://example.com/npr',
      }),
      makeItem({
        id: 'unrelated-item',
        title: 'Local bakery wins national award',
        source: { name: 'CBC', type: 'rss' },
        url: 'https://example.com/bakery',
      }),
    ]);

    render(<HomeScreen />);
    await waitFor(() => screen.getByText('Senate passes sweeping climate legislation'));

    expect(screen.getAllByText(/See how 1 other outlet covered this/)).toHaveLength(2);

    fireEvent.press(screen.getAllByText(/See how 1 other outlet covered this/)[0]);

    await waitFor(() => expect(screen.getByText('Coverage Comparison')).toBeTruthy());
    // Appears once in the feed card behind the modal, once inside the modal.
    expect(screen.getAllByText('Senate passes sweeping climate legislation bill')).toHaveLength(2);
  });

  describe('sports section', () => {
    const injury = { ...makeItem(), id: 'sport', title: 'Eagles Injury Report', team: 'Eagles', publishedAt: new Date() };

    beforeEach(async () => {
      mockNewsService.fetchAllNews.mockResolvedValue([makeItem()]);
      (sportsService.getNews as jest.Mock).mockResolvedValue([injury]);
      await preferencesService.savePreferences({ location: 'philadelphia' });
    });

    it('turns to sports and back', async () => {
      render(<HomeScreen />);
      fireEvent.press(await screen.findByLabelText('Sports'));
      // The headline can also be up front, in Around Philadelphia: wait for the page's tag.
      await waitFor(() => expect(screen.getByText('Injury')).toBeTruthy());
      expect(screen.getAllByText('Eagles Injury Report').length).toBeGreaterThan(0);
      expect(screen.queryByLabelText('Listen to your daily briefing')).toBeNull();

      // A tap while the page is still turning is let go, so tap till it takes.
      await waitFor(() => {
        fireEvent.press(screen.getByLabelText('Front Page'));
        expect(screen.getByLabelText('Listen to your daily briefing')).toBeTruthy();
      }, { timeout: 6000 });
    });

    it('explains a story for the team, without asking about or using preferences', async () => {
      await preferencesService.savePreferences({ location: 'philadelphia', ageRange: '25-34' });
      const ask = jest.spyOn(aiConsentService, 'askIfNeeded');
      ask.mockClear();
      mockCacheService.getExplanation.mockResolvedValue({ fact: null, relevance: null });
      mockAiService.explainNews.mockResolvedValue({ summary: 'A fact.', impact: 'The Eagles are thin at corner.', level: 'direct' });
      render(<HomeScreen />);
      fireEvent.press(await screen.findByLabelText('Sports'));
      await screen.findByText('Injury');
      const buttons = screen.getAllByText('Illuminate');
      fireEvent.press(buttons[buttons.length - 1]);

      await waitFor(() => expect(screen.getByText('What It Means for the Eagles')).toBeTruthy());
      expect(ask).toHaveBeenCalledWith(expect.objectContaining({ age: 'unspecified', region: 'unspecified' }));
      expect(mockAiService.getSides).not.toHaveBeenCalled();
    });
  });

  describe('daily briefing', () => {
    it('generates a script for the top stories and speaks it', async () => {
      mockNewsService.fetchAllNews.mockResolvedValue([makeItem()]);
      mockBriefingService.getBriefing.mockResolvedValue({ script: 'Good morning, here is your briefing.' });

      render(<HomeScreen />);
      await waitFor(() => screen.getByText('A big headline'));

      fireEvent.press(screen.getByLabelText('Listen to your daily briefing'));

      await waitFor(() => expect(mockBriefingService.getBriefing).toHaveBeenCalled());
      await waitFor(() => expect(mockSpeech.speak).toHaveBeenCalledWith(
        'Good morning, here is your briefing.',
        expect.objectContaining({ onDone: expect.any(Function) })
      ));
      await waitFor(() => expect(screen.getByLabelText('Stop briefing')).toBeTruthy());
    });

    it('stops speech and resets to idle when tapped again while speaking', async () => {
      mockNewsService.fetchAllNews.mockResolvedValue([makeItem()]);
      mockBriefingService.getBriefing.mockResolvedValue({ script: 'A script.' });

      render(<HomeScreen />);
      await waitFor(() => screen.getByText('A big headline'));

      fireEvent.press(screen.getByLabelText('Listen to your daily briefing'));
      await waitFor(() => screen.getByLabelText('Stop briefing'));

      fireEvent.press(screen.getByLabelText('Stop briefing'));

      expect(mockSpeech.stop).toHaveBeenCalled();
      await waitFor(() => expect(screen.getByLabelText('Listen to your daily briefing')).toBeTruthy());
    });

    it('returns to idle and never calls speak when the briefing request fails', async () => {
      mockNewsService.fetchAllNews.mockResolvedValue([makeItem()]);
      mockBriefingService.getBriefing.mockRejectedValue(new Error('Too many requests.'));

      render(<HomeScreen />);
      await waitFor(() => screen.getByText('A big headline'));

      fireEvent.press(screen.getByLabelText('Listen to your daily briefing'));

      await waitFor(() => expect(screen.getByLabelText(/Briefing unavailable/)).toBeTruthy());
      expect(mockSpeech.speak).not.toHaveBeenCalled();
    });

    it('does not show the briefing banner when there are no articles', async () => {
      mockNewsService.fetchAllNews.mockResolvedValue([]);
      render(<HomeScreen />);

      await waitFor(() => expect(screen.getByText(/Couldn't load the news/)).toBeTruthy());
      expect(screen.queryByLabelText('Listen to your daily briefing')).toBeNull();
    });
  });

  describe('section headers', () => {
    it('splits the feed into "Top Stories" and "More" sections', async () => {
      mockNewsService.fetchAllNews.mockResolvedValue([
        makeItem({ id: 'a', title: 'Story A' }),
        makeItem({ id: 'b', title: 'Story B', url: 'https://example.com/b' }),
        makeItem({ id: 'c', title: 'Story C', url: 'https://example.com/c' }),
        makeItem({ id: 'd', title: 'Story D', url: 'https://example.com/d' }),
      ]);

      render(<HomeScreen />);
      await waitFor(() => screen.getByText('Story D'));

      expect(screen.getByText('Top Stories')).toBeTruthy();
      expect(screen.getByText('More')).toBeTruthy();
    });

    it('puts the reader\'s city first, above newer national stories', async () => {
      await preferencesService.savePreferences({ location: 'kansas-city' });
      mockNewsService.fetchAllNews.mockResolvedValue([
        makeItem({ id: 'bbc', title: 'BBC story', publishedAt: new Date() }),
        makeItem({ id: 'kcur', title: 'KCUR story', url: 'https://example.com/k', source: { name: 'KCUR', type: 'rss' }, publishedAt: new Date(Date.now() - 3600_000) }),
      ]);

      render(<HomeScreen />);
      await waitFor(() => screen.getByText('Local News · Kansas City'));

      const titles = screen.getAllByText(/^(BBC|KCUR) story$/).map(node => node.props.children);
      expect(titles).toEqual(['KCUR story', 'BBC story']);
    });

    it('omits the "More" section when there are only enough stories for "Top Stories"', async () => {
      mockNewsService.fetchAllNews.mockResolvedValue([makeItem()]);

      render(<HomeScreen />);
      await waitFor(() => screen.getByText('A big headline'));

      expect(screen.getByText('Top Stories')).toBeTruthy();
      expect(screen.queryByText('More')).toBeNull();
    });
  });

  describe('engagement stats', () => {
    it('shows upvote and comment counts for a Reddit item that has them', async () => {
      mockNewsService.fetchAllNews.mockResolvedValue([
        makeItem({ source: { name: 'r/worldnews', type: 'reddit' }, score: 1500, commentCount: 342 }),
      ]);

      render(<HomeScreen />);

      await waitFor(() => expect(screen.getByText('1.5k')).toBeTruthy());
      expect(screen.getByText('342')).toBeTruthy();
    });

    it('shows no engagement stats for an RSS item, which has no score/commentCount', async () => {
      mockNewsService.fetchAllNews.mockResolvedValue([makeItem()]);

      render(<HomeScreen />);
      await waitFor(() => screen.getByText('A big headline'));

      expect(screen.UNSAFE_queryByProps({ name: 'arrow-upward' })).toBeNull();
      expect(screen.UNSAFE_queryByProps({ name: 'chat-bubble-outline' })).toBeNull();
    });
  });

  it('force-refreshes and clears the cache on pull-to-refresh', async () => {
    mockNewsService.fetchAllNews.mockResolvedValue([makeItem()]);
    render(<HomeScreen />);
    await waitFor(() => screen.getByText('A big headline'));

    // Initial mount loads without forcing a cache clear.
    expect(mockNewsService.clearCache).not.toHaveBeenCalled();

    const refreshControl = screen.UNSAFE_getByType(RefreshControl);
    fireEvent(refreshControl, 'refresh');

    await waitFor(() => expect(mockNewsService.clearCache).toHaveBeenCalledTimes(1));
  });
});
