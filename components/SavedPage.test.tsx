import { fireEvent, render, screen } from '@testing-library/react-native';
import { createRef } from 'react';
import { Linking } from 'react-native';

import { SavedPage } from './SavedPage';

const items = [
  { url: 'https://whyy.org/a', kind: 'story' as const, title: 'Council passes budget', detail: 'WHYY', savedAt: Date.now(), publishedAt: Date.now() },
  { url: 'https://guide.michelin.com/x', kind: 'place' as const, title: 'Vetri', detail: 'Italian · $$$$', savedAt: Date.now() },
];

it('lists stories, then places, and opens each', () => {
  const onOpenArticle = jest.fn();
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  render(<SavedPage items={items} onOpenArticle={onOpenArticle} listRef={createRef()} onScroll={jest.fn()} bottomInset={0} />);
  expect(screen.getByRole('header', { name: 'Stories' })).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Places' })).toBeTruthy();
  fireEvent.press(screen.getByText('Council passes budget'));
  expect(onOpenArticle).toHaveBeenCalledWith(expect.objectContaining({ url: 'https://whyy.org/a' }));
  fireEvent.press(screen.getByText('Vetri'));
  expect(openURL).toHaveBeenCalledWith('https://guide.michelin.com/x');
  expect(screen.getByLabelText('Saved. Remove Vetri from Saved')).toBeTruthy();
});

it('says how to save when there is nothing', () => {
  render(<SavedPage items={[]} onOpenArticle={jest.fn()} listRef={createRef()} onScroll={jest.fn()} bottomInset={0} />);
  expect(screen.getByText(/Tap the bookmark/)).toBeTruthy();
});
