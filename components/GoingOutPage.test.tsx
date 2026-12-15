import { fireEvent, render, screen } from '@testing-library/react-native';
import { createRef } from 'react';
import { Linking } from 'react-native';

import { GoingOutPage } from './GoingOutPage';

const now = new Date(2026, 11, 14, 18, 0);
const show = { id: 'a', name: 'Tommy Pope', date: '2026-12-17', time: '19:30', venue: 'Helium Comedy Club', url: 'https://club/1', kind: 'Comedy', source: 'club' as const };
const page = (listings: object, roundups: never[] = []) => {
  const onOpenArticle = jest.fn();
  render(
    <GoingOutPage
      state={{ status: 'ready', listings: { events: [], ...listings } }}
      cityName="Philadelphia"
      roundups={roundups}
      onOpenArticle={onOpenArticle}
      listRef={createRef()}
      onScroll={jest.fn()}
      bottomInset={0}
      now={now}
    />
  );
  return onOpenArticle;
};

it("lists a club's shows by day, credits the club, and drops last night's", () => {
  page({ events: [{ ...show, id: 'old', name: 'Yesterday', date: '2026-12-13' }, show], clubs: ['Helium Comedy Club'] });
  expect(screen.getByText('Thursday, Dec 17')).toBeTruthy();
  expect(screen.getByText('7:30 PM · Helium Comedy Club')).toBeTruthy();
  expect(screen.getByText("Shows from Helium Comedy Club's own listings.")).toBeTruthy();
  expect(screen.queryByText('Yesterday')).toBeNull();
  expect(screen.queryByText(/Ticketmaster/)).toBeNull();
  expect(screen.getByHintText("Opens the club's page for tickets")).toBeTruthy();
});

it("puts the papers' events stories first, once each, and opens them", () => {
  const pick = { title: 'Holiday lights at Rose Tree Park', url: 'https://phillyvoice.com/a', outlet: 'PhillyVoice', publishedAt: '2026-12-14T15:00:00Z' };
  const roundup = { id: 'r', title: 'Things to do this weekend', url: 'https://billypenn.com/b', source: { name: 'Billy Penn' } } as never;
  const onOpenArticle = page({ picks: [pick, { ...pick }] }, [roundup]);
  expect(screen.getAllByText('Holiday lights at Rose Tree Park')).toHaveLength(1);
  expect(screen.getByText('PhillyVoice')).toBeTruthy();
  fireEvent.press(screen.getByText('Holiday lights at Rose Tree Park'));
  expect(onOpenArticle).toHaveBeenCalledWith(expect.objectContaining({ url: 'https://phillyvoice.com/a', source: { name: 'PhillyVoice', type: 'rss' } }));
  expect(screen.getByText('Things to do this weekend')).toBeTruthy();
});

it("credits SeatGeek with its logo, linked to its home page", () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  page({ events: [{ ...show, source: 'seatgeek', venue: 'The Met' }] });
  expect(screen.getByText('Listings and tickets from')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('SeatGeek'));
  expect(openURL).toHaveBeenCalledWith('https://seatgeek.com');
  expect(screen.getByHintText('Opens tickets on SeatGeek')).toBeTruthy();
});
