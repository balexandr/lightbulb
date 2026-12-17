import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Share } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { createRef } from 'react';

import { GamesPage } from './GamesPage';
import { quillResult } from '@/services/quillResult';
import { easternDay } from '@/utils/games';

jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn(() => Promise.resolve()) }));

it('leads with the crossword and opens it in the browser sheet', () => {
  render(<GamesPage listRef={createRef()} onScroll={jest.fn()} bottomInset={0} />);
  expect(screen.getByRole('header', { name: "Today's Crossword" })).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Puzzle of the Day' })).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Play Quill'));
  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://quill.noodlegames.co/?from=lightbulb');
});

it("shows today's Quill result when Quill hands it back, and shares it", async () => {
  await AsyncStorage.clear();
  const shared = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
  render(<GamesPage listRef={createRef()} onScroll={jest.fn()} bottomInset={0} />);
  await act(() => quillResult.set({ date: easternDay(new Date()), text: 'Quill #12\n⬛🟩🟩\n0:48', streak: 5, best: 9 }));
  expect(screen.getByText('Streak 5 · Best 9')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Share your Quill result'));
  expect(shared).toHaveBeenCalledWith({ message: 'Quill #12\n⬛🟩🟩\n0:48\nhttps://quill.noodlegames.co' });
});
