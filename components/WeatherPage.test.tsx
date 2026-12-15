import { fireEvent, render, screen } from '@testing-library/react-native';
import { createRef } from 'react';

import { WeatherPage } from './WeatherPage';

const page = (town: object) =>
  render(<WeatherPage state={{ status: 'ready', forecast: { days: [], alerts: [], ...town } }} cityName="Philadelphia" listRef={createRef()} onScroll={jest.fn()} bottomInset={0} />);

const today = { date: '2026-12-15', name: 'Today', high: 66, low: 41, summary: 'Light Rain Likely', rain: 63, icon: 'weather-rainy', detail: 'Rain likely.', night: { summary: 'Rain', icon: 'weather-rainy', detail: 'Rain tonight.' } };
const wednesday = { date: '2026-12-16', name: 'Wednesday', high: 43, low: 30, summary: 'Sunny', icon: 'weather-sunny' };

it("shows today, tonight and the week, and credits the Weather Service", () => {
  page({ days: [today, wednesday], updated: '2026-12-15T21:08:32Z' });
  expect(screen.getByText('66° / 41°')).toBeTruthy();
  expect(screen.getByText('Rain likely.')).toBeTruthy();
  expect(screen.getByText(/Rain tonight\./)).toBeTruthy();
  expect(screen.getByText('Wed')).toBeTruthy();
  expect(screen.getByText('43° / 30°')).toBeTruthy();
  expect(screen.getByText(/^From the National Weather Service, updated/)).toBeTruthy();
});

it('puts warnings first and opens their details on a tap', () => {
  page({ days: [today], alerts: [{ id: 'w', event: 'Winter Storm Warning', severity: 'Severe', ends: '2026-12-17T12:00:00Z', description: 'Heavy snow.', instruction: 'Stay off the roads.' }] });
  expect(screen.getByText('Winter Storm Warning')).toBeTruthy();
  expect(screen.queryByText('Heavy snow.')).toBeNull();
  fireEvent.press(screen.getByText('Winter Storm Warning'));
  expect(screen.getByText('Heavy snow.')).toBeTruthy();
  expect(screen.getByText('Stay off the roads.')).toBeTruthy();
});

it('says so when the weather will not load', () => {
  render(<WeatherPage state={{ status: 'failed' }} cityName="Philadelphia" listRef={createRef()} onScroll={jest.fn()} bottomInset={0} />);
  expect(screen.getByText(/Couldn.t load the weather/)).toBeTruthy();
});
