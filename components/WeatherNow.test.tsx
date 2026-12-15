import { fireEvent, render, screen } from '@testing-library/react-native';

import { WeatherNow, WeatherWarning } from './WeatherNow';

const hour = { start: new Date(Date.now() - 10 * 60 * 1000).toISOString(), temperature: 52, summary: 'Light Rain', icon: 'weather-rainy' as const };
const day = { date: '2026-12-15', name: 'Today', high: 66, low: 41, summary: 'Rain', icon: 'weather-rainy' as const };
const ready = (forecast: object) => ({ status: 'ready' as const, forecast: { days: [day], alerts: [], ...forecast } });

it("shows the hour's temperature and opens the weather", () => {
  const onPress = jest.fn();
  render(<WeatherNow state={ready({ hours: [hour] })} onPress={onPress} />);
  expect(screen.getByText('52°')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('52 degrees, light rain'));
  expect(onPress).toHaveBeenCalled();
});

it("falls back to today's high, and shows nothing while loading", () => {
  const { rerender } = render(<WeatherNow state={ready({})} onPress={jest.fn()} />);
  expect(screen.getByText('66°')).toBeTruthy();
  rerender(<WeatherNow state={{ status: 'loading' }} onPress={jest.fn()} />);
  expect(screen.queryByText('66°')).toBeNull();
});

it('warns only while there is a warning, worst first', () => {
  const alerts = [
    { id: 'a', event: 'Winter Storm Warning', severity: 'Severe', ends: '2026-12-17T12:00:00Z' },
    { id: 'b', event: 'Wind Advisory', severity: 'Moderate' },
  ];
  const onPress = jest.fn();
  const { rerender } = render(<WeatherWarning state={ready({ alerts })} onPress={onPress} />);
  expect(screen.getByText(/Winter Storm Warning · \+1/)).toBeTruthy();
  expect(screen.getByText(/^until /)).toBeTruthy();
  fireEvent.press(screen.getByText(/Winter Storm Warning/));
  expect(onPress).toHaveBeenCalled();
  rerender(<WeatherWarning state={ready({})} onPress={onPress} />);
  expect(screen.queryByText(/Winter Storm Warning/)).toBeNull();
});
