import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Linking } from 'react-native';

import { TeaserCard, TURN_MS } from './TeaserCard';

const taqueria = { id: 'https://e.com/t', title: 'Taqueria opens in Fishtown', url: 'https://e.com/t', source: { name: 'Eater', type: 'rss' as const }, publishedAt: new Date() };
const rows = [
  {
    section: 'going-out' as const,
    items: [
      { label: 'Tonight', text: 'Late Set · Helium · 9:30 PM', link: 'https://helium.example/late' },
      { label: 'Tonight', text: 'Quizzo at 12 bars' },
    ],
  },
  { section: 'food' as const, items: [{ label: 'Just Opened', text: 'Taqueria opens in Fishtown', article: taqueria }] },
];
const none = { onOpen: jest.fn(), onOpenArticle: jest.fn() };

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('opens the story shown, not just its page', async () => {
  const onOpen = jest.fn();
  const onOpenArticle = jest.fn();
  render(<TeaserCard cityName="Philadelphia" teasers={rows} onOpen={onOpen} onOpenArticle={onOpenArticle} />);
  await act(async () => {});
  expect(screen.getByRole('header', { name: 'Around Philadelphia' })).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Just Opened: Taqueria opens in Fishtown'));
  expect(onOpenArticle).toHaveBeenCalledWith(taqueria);
  expect(onOpen).not.toHaveBeenCalled();
});

it("opens a show's own page", async () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  render(<TeaserCard cityName="Philadelphia" teasers={rows} {...none} />);
  await act(async () => {});
  fireEvent.press(screen.getByLabelText('Tonight: Late Set · Helium · 9:30 PM'));
  expect(openURL).toHaveBeenCalledWith('https://helium.example/late');
});

it('opens the page for something that is no one thing', async () => {
  const onOpen = jest.fn();
  render(<TeaserCard cityName="Philadelphia" teasers={rows} onOpen={onOpen} onOpenArticle={jest.fn()} />);
  await act(async () => {});
  act(() => jest.advanceTimersByTime(TURN_MS + 1000));
  fireEvent.press(screen.getByLabelText('Tonight: Quizzo at 12 bars'));
  expect(onOpen).toHaveBeenCalledWith('going-out');
});

it('turns a row through its items', async () => {
  render(<TeaserCard cityName="Philadelphia" teasers={rows} {...none} />);
  await act(async () => {});
  expect(screen.getByLabelText('Tonight: Late Set · Helium · 9:30 PM')).toBeTruthy();
  act(() => jest.advanceTimersByTime(TURN_MS + 1000));
  expect(screen.getByLabelText('Tonight: Quizzo at 12 bars')).toBeTruthy();
});

it('holds still for Reduce Motion', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  render(<TeaserCard cityName="Philadelphia" teasers={rows} {...none} />);
  await act(async () => {});
  act(() => jest.advanceTimersByTime(3 * TURN_MS));
  expect(screen.getByLabelText('Tonight: Late Set · Helium · 9:30 PM')).toBeTruthy();
});

it('shows nothing with nothing to tease', () => {
  render(<TeaserCard cityName="Philadelphia" teasers={[]} {...none} />);
  expect(screen.queryByText('Around Philadelphia')).toBeNull();
});
