import { fireEvent, render, screen } from '@testing-library/react-native';
import { createRef } from 'react';
import { Linking } from 'react-native';

import { FoodPage } from './FoodPage';

const pick = (name: string, extra: object = {}) => ({ name, award: '1 Star', cuisine: 'Contemporary', price: '$$$$', address: '261 S. 21st St., Philadelphia, PA', guide: `https://guide.michelin.com/${name}`, ...extra });
const story = (title: string, kind: string) => ({ title, url: `https://philly.eater.com/${title.length}`, outlet: 'Eater Philly', publishedAt: new Date().toISOString(), kind });
const off = { on: false, here: null, neighborhood: null, home: null, denied: false, toggle: jest.fn() };
const page = (listings: object, nearby: object = off, patio: number | null = null) => {
  const onOpenArticle = jest.fn();
  render(<FoodPage state={{ status: 'ready', listings: { picks: [], stories: [], ...listings } } as never} cityName="Philadelphia" nearby={{ ...off, ...nearby }} patio={patio} onOpenArticle={onOpenArticle} listRef={createRef()} onScroll={jest.fn()} bottomInset={0} />);
  return onOpenArticle;
};

it("sorts the papers' stories into the page's sections, and opens them", () => {
  const onOpenArticle = page({ stories: [story('Taqueria opens in Fishtown', 'opened'), story('Old Diner shuts', 'closing'), story('14 Best Sushi Spots', 'guide')] });
  expect(screen.getByText('Just Opened')).toBeTruthy();
  expect(screen.getByText('Closing')).toBeTruthy();
  expect(screen.getByText('Guides')).toBeTruthy();
  expect(screen.queryByText('Coming Soon')).toBeNull();
  fireEvent.press(screen.getByText('Taqueria opens in Fishtown'));
  expect(onOpenArticle).toHaveBeenCalledWith(expect.objectContaining({ title: 'Taqueria opens in Fishtown' }));
});

it("lists the Guide's picks with a way to book, eight at first", () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  page({ picks: [pick('Provenance', { book: 'https://www.opentable.com/r/provenance-philadelphia', website: 'https://provenancephl.com/' }), ...Array.from({ length: 9 }, (_, i) => pick(`Place ${i}`))] });
  expect(screen.getByText("Critics' Picks")).toBeTruthy();
  fireEvent.press(screen.getByText('Book on OpenTable'));
  expect(openURL).toHaveBeenCalledWith('https://www.opentable.com/r/provenance-philadelphia');
  expect(screen.getByText('Show 2 more')).toBeTruthy();
  expect(screen.queryByText('Place 8')).toBeNull();
  expect(screen.getAllByText('Find on OpenTable').length).toBeGreaterThan(0);
  fireEvent.press(screen.getByText('Show 2 more'));
  expect(screen.queryByText('Show 2 more')).toBeNull();
});

it('puts the nearest picks first, with how far, once the reader turns it on', () => {
  const picks = [pick('Far Away', { lat: 40.1, lng: -75.1 }), pick('Next Door', { lat: 39.953, lng: -75.164 })];
  page({ picks });
  expect(screen.getAllByText(/Far Away|Next Door/).map(node => node.props.children)).toEqual(['Far Away', 'Next Door']);
  expect(screen.getByRole('switch', { name: 'Nearest first' }).props.accessibilityState).toEqual({ checked: false });

  screen.unmount();
  page({ picks }, { on: true, here: { lat: 39.9524, lng: -75.1636 } });
  expect(screen.getAllByText(/Far Away|Next Door/).map(node => node.props.children)).toEqual(['Next Door', 'Far Away']);
  expect(screen.getByText('1 min walk · Contemporary · $$$$')).toBeTruthy();
});

it('asks for the location only when the switch is tapped', () => {
  const toggle = jest.fn();
  page({ picks: [pick('Vetri')] }, { toggle });
  expect(toggle).not.toHaveBeenCalled();
  fireEvent.press(screen.getByRole('switch', { name: 'Nearest first' }));
  expect(toggle).toHaveBeenCalledTimes(1);
});

it("names the reader's neighborhood on the switch when sorting by it", () => {
  page({ picks: [pick('Vetri', { lat: 39.95, lng: -75.16 })] }, { on: true, here: { lat: 39.97, lng: -75.13 }, neighborhood: 'Fishtown' });
  expect(screen.getByText('Near Fishtown')).toBeTruthy();
});

it('says what a place is like, and what to know before going', () => {
  page({ picks: [pick('Provenance', { features: ['intimate', 'tasting', 'counter', 'cash'] })] });
  expect(screen.getByText('Intimate · Counter seats')).toBeTruthy();
  expect(screen.getByText('Tasting menu: plan on 2 to 3 hours · Cash only')).toBeTruthy();
});

it('filters the picks by what they have, offering only what the city has', () => {
  page({ picks: [pick('Garden Spot', { features: ['patio'] }), pick('Indoors'), pick('Cheap Eats', { award: 'Bib Gourmand' })] });
  expect(screen.queryByRole('togglebutton', { name: 'Brunch' })).toBeNull();
  fireEvent.press(screen.getByRole('togglebutton', { name: 'Patio' }));
  expect(screen.getByText('Garden Spot')).toBeTruthy();
  expect(screen.queryByText('Indoors')).toBeNull();
  fireEvent.press(screen.getByRole('togglebutton', { name: 'Good value' }));
  expect(screen.getByText('Cheap Eats')).toBeTruthy();
  expect(screen.queryByText('Garden Spot')).toBeNull();
  fireEvent.press(screen.getByRole('togglebutton', { name: 'Good value' }));
  expect(screen.getByText('Indoors')).toBeTruthy();
});

it('says when it is patio weather', () => {
  page({ picks: [pick('Garden Spot', { features: ['patio'] })] }, off, 72);
  expect(screen.getByText('Patio · 72°')).toBeTruthy();
});
