import { currentHour, fromAlerts, fromForecast, fromHourly, iconFor, patioWeather, warningBody } from './weather';

const period = (name: string, startTime: string, isDaytime: boolean, temperature: number, shortForecast: string, rain: number | null = null) => ({
  name,
  startTime,
  isDaytime,
  temperature,
  temperatureUnit: 'F',
  probabilityOfPrecipitation: { value: rain },
  shortForecast,
  detailedForecast: `${shortForecast}, near ${temperature}.`,
});

describe('the forecast', () => {
  it('pairs each day with its night', () => {
    const days = fromForecast([
      period('This Afternoon', '2026-12-15T16:00:00-05:00', true, 66, 'Light Rain Likely', 63),
      period('Tonight', '2026-12-15T18:00:00-05:00', false, 41, 'Rain', 99),
      period('Wednesday', '2026-12-16T06:00:00-05:00', true, 43, 'Sunny', 5),
      period('Wednesday Night', '2026-12-16T18:00:00-05:00', false, 30, 'Mostly Clear'),
    ]);
    expect(days).toHaveLength(2);
    expect(days[0]).toMatchObject({ date: '2026-12-15', name: 'Today', high: 66, low: 41, rain: 63, icon: 'weather-rainy', night: { summary: 'Rain', rain: 99 } });
    expect(days[1]).toMatchObject({ name: 'Wednesday', high: 43, low: 30, icon: 'weather-sunny' });
    expect(days[1].rain).toBeUndefined();
  });

  it('starts with tonight alone when written in the evening', () => {
    const days = fromForecast([
      period('Tonight', '2026-12-15T18:00:00-05:00', false, 41, 'Partly Cloudy'),
      period('Wednesday', '2026-12-16T06:00:00-05:00', true, 43, 'Sunny'),
    ]);
    expect(days[0]).toMatchObject({ name: 'Tonight', low: 41, icon: 'weather-night-partly-cloudy' });
    expect(days[0].high).toBeUndefined();
    expect(days[1]).toMatchObject({ name: 'Wednesday', high: 43 });
  });

  it('reads Celsius as Fahrenheit', () => {
    const [day] = fromForecast([{ ...period('Today', '2026-12-15T06:00:00-05:00', true, 10, 'Sunny'), temperatureUnit: 'C' }]);
    expect(day.high).toBe(50);
  });

  it('picks a picture for the sky', () => {
    expect(iconFor('Chance Showers And Thunderstorms', true)).toBe('weather-lightning-rainy');
    expect(iconFor('Rain And Snow Likely', true)).toBe('weather-snowy-rainy');
    expect(iconFor('Mostly Cloudy then Light Snow', true)).toBe('weather-snowy');
    expect(iconFor('Patchy Fog', true)).toBe('weather-fog');
    expect(iconFor('Partly Sunny', true)).toBe('weather-partly-cloudy');
    expect(iconFor('Mostly Cloudy', true)).toBe('weather-cloudy');
    expect(iconFor('Clear', false)).toBe('weather-night');
  });
});

describe('warnings', () => {
  const alert = (event: string, severity: string, ends: string | null, extra: object = {}) => ({
    properties: { id: event + ends, event, severity, ends, expires: ends, status: 'Actual', messageType: 'Alert', description: 'More.', ...extra },
  });
  const now = new Date('2026-12-15T20:00:00Z');

  it('keeps real, current ones, worst first, one per kind', () => {
    const alerts = fromAlerts(
      [
        alert('Wind Advisory', 'Moderate', '2026-12-16T12:00:00Z'),
        alert('Winter Storm Warning', 'Severe', '2026-12-17T12:00:00Z'),
        alert('Winter Storm Warning', 'Severe', '2026-12-17T18:00:00Z'),
        alert('Old Advisory', 'Minor', '2026-12-15T10:00:00Z'),
        alert('Drill', 'Severe', null, { status: 'Test' }),
        alert('Called Off', 'Severe', null, { messageType: 'Cancel' }),
      ],
      now
    );
    expect(alerts.map(a => a.event)).toEqual(['Winter Storm Warning', 'Wind Advisory']);
    expect(alerts[0]).toMatchObject({ severity: 'Severe', ends: '2026-12-17T12:00:00Z', description: 'More.' });
  });
});

describe('the hour', () => {
  const hours = fromHourly([
    period('', '2026-12-15T16:00:00-05:00', true, 52, 'Light Rain'),
    period('', '2026-12-15T17:00:00-05:00', false, 50, 'Rain'),
  ]);

  it('reads each hour, and finds the one it is now', () => {
    expect(hours[1]).toMatchObject({ temperature: 50, summary: 'Rain', icon: 'weather-rainy' });
    expect(currentHour(hours, new Date('2026-12-15T21:30:00Z'))?.temperature).toBe(52);
    expect(currentHour(hours, new Date('2026-12-15T22:05:00Z'))?.temperature).toBe(50);
  });

  it('has nothing once the forecast is behind the clock', () => {
    expect(currentHour(hours, new Date('2026-12-16T03:00:00Z'))).toBeUndefined();
    expect(currentHour(undefined)).toBeUndefined();
  });
});

describe('patio weather', () => {
  const now = new Date('2026-06-12T18:20:00-04:00');
  const hours = (temperatures: number[], summary = 'Sunny') =>
    ({ days: [], alerts: [], hours: temperatures.map((temperature, i) => ({ start: new Date(now.getTime() + (i - 0.3) * 3600_000).toISOString(), temperature, summary, icon: 'weather-sunny' })) }) as never;

  it('is the temperature now when the next hours are dry and mild', () => {
    expect(patioWeather(hours([74, 72, 70, 68]), now)).toBe(74);
  });
  it('is nothing in the cold, the heat, or the rain', () => {
    expect(patioWeather(hours([64, 60, 57, 55]), now)).toBeNull();
    expect(patioWeather(hours([95, 93, 90, 89]), now)).toBeNull();
    expect(patioWeather(hours([74, 72, 70, 68], 'Chance Showers'), now)).toBeNull();
    expect(patioWeather(hours([74]), now)).toBeNull();
  });
});

describe('warningBody', () => {
  const alert = { id: '1', event: 'Winter Storm Warning', severity: 'Severe' as const };
  it("says what to do, in one sentence, or what it is", () => {
    expect(warningBody({ ...alert, instruction: 'Travel only if you must. Keep a flashlight handy.' })).toBe('Travel only if you must.');
    expect(warningBody({ ...alert, headline: 'Winter Storm Warning until 7 PM Thursday' })).toBe('Winter Storm Warning until 7 PM Thursday');
    expect(warningBody(alert)).toBe('Winter Storm Warning');
  });
  it('keeps a long one short', () => {
    const body = warningBody({ ...alert, instruction: 'word '.repeat(80) });
    expect(body.length).toBeLessThanOrEqual(170);
    expect(body.endsWith('…')).toBe(true);
  });
});
