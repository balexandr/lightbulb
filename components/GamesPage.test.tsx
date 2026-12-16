import { fireEvent, render, screen } from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';
import { createRef } from 'react';

import { GamesPage } from './GamesPage';

jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn(() => Promise.resolve()) }));

it('leads with the crossword and opens it in the browser sheet', () => {
  render(<GamesPage listRef={createRef()} onScroll={jest.fn()} bottomInset={0} />);
  expect(screen.getByRole('header', { name: "Today's Crossword" })).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Puzzle of the Day' })).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Play Quill'));
  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://quill.noodlegames.co');
});
