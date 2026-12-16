import { fireEvent, render, screen } from '@testing-library/react-native';
import { createRef } from 'react';

import { NeighborhoodPage } from './NeighborhoodPage';

const home = { name: 'Fishtown', region: 'philadelphia' as const, lat: 39.9713, lng: -75.1338 };
const story = (title: string, description?: string) => ({ id: title, title, url: `https://e.com/${title.length}`, source: { name: 'WHYY', type: 'rss' as const }, publishedAt: new Date(), description });
const onIlluminate = jest.fn();
const page = (news: object[], food: object = { status: 'loading' }, goingOut: object = { status: 'loading' }) => {
  const onOpenArticle = jest.fn();
  render(<NeighborhoodPage home={home} news={news as never} food={food as never} goingOut={goingOut as never} onOpenArticle={onOpenArticle} onIlluminate={onIlluminate} related={new Map()} listRef={createRef()} onScroll={jest.fn()} bottomInset={0} />);
  return onOpenArticle;
};

it('puts the stories that name the neighborhood first, and opens them', () => {
  const onOpenArticle = page([story('Council approves budget'), story('New bakery opens on Frankford Ave', 'The Fishtown shop sells rye.'), story('Fishtown pier reopens')]);
  expect(screen.getByRole('header', { name: 'In Fishtown' })).toBeTruthy();
  expect(screen.getByText('Fishtown pier reopens')).toBeTruthy();
  expect(screen.getByText('New bakery opens on Frankford Ave')).toBeTruthy();
  expect(screen.queryByText('Council approves budget')).toBeNull();
  fireEvent.press(screen.getByText('Fishtown pier reopens'));
  expect(onOpenArticle).toHaveBeenCalledWith(expect.objectContaining({ title: 'Fishtown pier reopens' }));
});

it('says so when there is nothing about it yet', () => {
  page([story('Council approves budget')]);
  expect(screen.getByText(/Nothing about Fishtown in the local news right now/)).toBeTruthy();
});

it('lists the closest Critics’ Picks with a walk time, and quizzo nearby', () => {
  page(
    [],
    { status: 'ready', listings: { stories: [], picks: [{ name: 'Far Off', award: '1 Star', address: '', guide: 'g1', lat: 39.92, lng: -75.2 }, { name: 'Down The Block', award: 'Bib Gourmand', address: '', guide: 'g2', lat: 39.972, lng: -75.134 }] } },
    { status: 'ready', listings: { events: [], quizzo: [{ bar: 'Johnny Brenda’s', day: 'Tuesday', time: '8:00 PM', neighborhood: 'Fishtown', suburbs: false }, { bar: 'Far Bar', day: 'Monday', neighborhood: 'Manayunk', suburbs: false }] } }
  );
  expect(screen.getByText('Down The Block · Bib Gourmand')).toBeTruthy();
  expect(screen.getByText(/min walk/)).toBeTruthy();
  expect(screen.getByText('Johnny Brenda’s')).toBeTruthy();
  expect(screen.getByText(/8:00 PM · Fishtown/)).toBeTruthy();
  expect(screen.queryByText('Far Bar')).toBeNull();
});

it('offers Illuminate on a story with enough to explain, as the front page does', () => {
  const long = 'The Fishtown pier reopens after two years of repairs, with new lighting, a fishing deck and longer hours through the summer season ahead.';
  page([story('Fishtown pier reopens', long), story('Fishtown in brief')]);
  const buttons = screen.getAllByTestId('illuminate-button');
  expect(buttons).toHaveLength(1);
  fireEvent.press(buttons[0]);
  expect(onIlluminate).toHaveBeenCalledWith(expect.objectContaining({ title: 'Fishtown pier reopens' }));
});
