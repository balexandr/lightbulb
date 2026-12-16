import { fireEvent, render, screen } from '@testing-library/react-native';
import { createRef } from 'react';
import { Linking } from 'react-native';

import { FoodPage } from './FoodPage';

const pick = (name: string, extra: object = {}) => ({ name, award: '1 Star', cuisine: 'Contemporary', price: '$$$$', address: '261 S. 21st St., Philadelphia, PA', guide: `https://guide.michelin.com/${name}`, ...extra });
const story = (title: string, kind: string) => ({ title, url: `https://philly.eater.com/${title.length}`, outlet: 'Eater Philly', publishedAt: new Date().toISOString(), kind });
const page = (listings: object) => {
  const onOpenArticle = jest.fn();
  render(<FoodPage state={{ status: 'ready', listings: { picks: [], stories: [], ...listings } } as never} cityName="Philadelphia" onOpenArticle={onOpenArticle} listRef={createRef()} onScroll={jest.fn()} bottomInset={0} />);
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
