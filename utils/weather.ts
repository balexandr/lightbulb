// The Weather page: the week's forecast, the hour's weather, and the
// Weather Service's warnings for the reader's city. Shared by the server route and the app.

export type WeatherIcon =
  | 'weather-sunny'
  | 'weather-night'
  | 'weather-partly-cloudy'
  | 'weather-night-partly-cloudy'
  | 'weather-cloudy'
  | 'weather-fog'
  | 'weather-windy'
  | 'weather-rainy'
  | 'weather-pouring'
  | 'weather-lightning-rainy'
  | 'weather-snowy'
  | 'weather-snowy-heavy'
  | 'weather-snowy-rainy'
  | 'weather-hail';

export interface WeatherDay {
  // YYYY-MM-DD, the city's own day.
  date: string;
  // "Today", "Tonight", "Wednesday".
  name: string;
  high?: number;
  low?: number;
  summary: string;
  // Chance of rain or snow, percent; left out when it's under 10.
  rain?: number;
  icon: WeatherIcon;
  // The Weather Service's own sentence or two.
  detail?: string;
  // The night after, when there's more to say than its low.
  night?: { summary: string; rain?: number; icon: WeatherIcon; detail?: string };
}

export interface WeatherAlert {
  id: string;
  event: string;
  headline?: string;
  severity: 'Extreme' | 'Severe' | 'Moderate' | 'Minor' | 'Unknown';
  ends?: string;
  description?: string;
  instruction?: string;
}

// One hour of the hourly forecast: what it's like out now.
export interface WeatherHour {
  start: string;
  temperature: number;
  summary: string;
  icon: WeatherIcon;
}

export interface Forecast {
  days: WeatherDay[];
  alerts: WeatherAlert[];
  // The next day, hour by hour; the app picks the one it's in.
  hours?: WeatherHour[];
  // When the Weather Service last wrote the forecast.
  updated?: string;
}

// The Weather Service's own words for the sky, plainest match first.
export function iconFor(summary: string, daytime: boolean): WeatherIcon {
  const sky = summary.toLowerCase();
  if (/thunder|t-storm/.test(sky)) return 'weather-lightning-rainy';
  if (/hail|sleet|ice pellets/.test(sky)) return 'weather-hail';
  if (/(snow|flurr).*(rain|drizzle)|(rain|drizzle).*(snow|flurr)|wintry|freezing/.test(sky)) return 'weather-snowy-rainy';
  if (/heavy snow|blizzard/.test(sky)) return 'weather-snowy-heavy';
  if (/snow|flurr/.test(sky)) return 'weather-snowy';
  if (/heavy rain/.test(sky)) return 'weather-pouring';
  if (/rain|shower|drizzle/.test(sky)) return 'weather-rainy';
  if (/fog|haze|smoke|mist/.test(sky)) return 'weather-fog';
  if (/wind|breezy|blustery/.test(sky)) return 'weather-windy';
  if (/partly|mostly sunny|mostly clear|few clouds/.test(sky)) return daytime ? 'weather-partly-cloudy' : 'weather-night-partly-cloudy';
  if (/cloud|overcast/.test(sky)) return 'weather-cloudy';
  return daytime ? 'weather-sunny' : 'weather-night';
}

export interface ForecastPeriod {
  name?: string;
  startTime?: string;
  isDaytime?: boolean;
  temperature?: number;
  temperatureUnit?: string;
  probabilityOfPrecipitation?: { value?: number | null };
  shortForecast?: string;
  detailedForecast?: string;
}

const chance = (period: ForecastPeriod) => {
  const value = period.probabilityOfPrecipitation?.value;
  return typeof value === 'number' && value >= 10 ? Math.round(value) : undefined;
};

const fahrenheit = (period: ForecastPeriod) =>
  typeof period.temperature !== 'number' ? undefined : period.temperatureUnit === 'C' ? Math.round((period.temperature * 9) / 5 + 32) : period.temperature;

// The Weather Service's half-days as days: each day with the night after
// it. A forecast written in the evening starts with the night alone.
export function fromForecast(periods: ForecastPeriod[]): WeatherDay[] {
  const days: WeatherDay[] = [];
  for (let i = 0; i < periods.length; i++) {
    const period = periods[i];
    const date = period.startTime?.slice(0, 10);
    const summary = period.shortForecast?.trim();
    if (!date || !summary) continue;
    const rain = chance(period);
    const detail = period.detailedForecast?.trim() || undefined;
    if (!period.isDaytime) {
      // Tonight, before tomorrow's day.
      days.push({ date, name: i === 0 ? 'Tonight' : period.name ?? 'Tonight', low: fahrenheit(period), summary, ...(rain ? { rain } : {}), icon: iconFor(summary, false), ...(detail ? { detail } : {}) });
      continue;
    }
    const next = periods[i + 1];
    const night = next && !next.isDaytime && next.startTime?.slice(0, 10) === date ? next : undefined;
    const nightSummary = night?.shortForecast?.trim();
    const nightRain = night ? chance(night) : undefined;
    days.push({
      date,
      name: i === 0 ? 'Today' : period.name ?? date,
      high: fahrenheit(period),
      ...(night ? { low: fahrenheit(night) } : {}),
      summary,
      ...(rain ? { rain } : {}),
      icon: iconFor(summary, true),
      ...(detail ? { detail } : {}),
      ...(night && nightSummary
        ? {
            night: {
              summary: nightSummary,
              ...(nightRain ? { rain: nightRain } : {}),
              icon: iconFor(nightSummary, false),
              ...(night.detailedForecast?.trim() ? { detail: night.detailedForecast.trim() } : {}),
            },
          }
        : {}),
    });
    if (night) i++;
  }
  return days;
}

export function fromHourly(periods: ForecastPeriod[], limit = 24): WeatherHour[] {
  return periods
    .filter(period => period.startTime && period.shortForecast && fahrenheit(period) !== undefined)
    .slice(0, limit)
    .map(period => ({
      start: period.startTime!,
      temperature: fahrenheit(period)!,
      summary: period.shortForecast!.trim(),
      icon: iconFor(period.shortForecast!, period.isDaytime !== false),
    }));
}

// The hour it is now, if the forecast still reaches it.
export function currentHour(hours: WeatherHour[] | undefined, now = new Date()): WeatherHour | undefined {
  const at = now.getTime();
  return hours?.find(hour => {
    const start = Date.parse(hour.start);
    return start <= at && at < start + 60 * 60 * 1000;
  });
}

export interface AlertFeature {
  id?: string;
  properties?: {
    id?: string;
    event?: string;
    headline?: string;
    severity?: string;
    status?: string;
    messageType?: string;
    ends?: string | null;
    expires?: string | null;
    description?: string;
    instruction?: string | null;
  };
}

const SEVERITIES = ['Extreme', 'Severe', 'Moderate', 'Minor', 'Unknown'] as const;

// Real, current warnings, worst first, one per kind.
export function fromAlerts(features: AlertFeature[], now = new Date()): WeatherAlert[] {
  const seen = new Set<string>();
  return features
    .map(feature => feature.properties ?? {})
    .filter(alert => alert.event && alert.status === 'Actual' && alert.messageType !== 'Cancel')
    .map(alert => {
      const severity = (SEVERITIES as readonly string[]).includes(alert.severity ?? '') ? (alert.severity as WeatherAlert['severity']) : 'Unknown';
      const ends = alert.ends ?? alert.expires ?? undefined;
      return {
        id: alert.id ?? alert.event!,
        event: alert.event!,
        ...(alert.headline ? { headline: alert.headline } : {}),
        severity,
        ...(ends ? { ends } : {}),
        ...(alert.description?.trim() ? { description: alert.description.trim() } : {}),
        ...(alert.instruction?.trim() ? { instruction: alert.instruction.trim() } : {}),
      };
    })
    .filter(alert => !alert.ends || Date.parse(alert.ends) > now.getTime())
    .sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity))
    .filter(alert => !seen.has(alert.event) && !!seen.add(alert.event));
}

// Patio weather: the next few hours dry and between 60 and 88 degrees. The
// temperature now, or null when it isn't.
const PATIO_HOURS = 4;
export function patioWeather(forecast: Forecast, now: Date = new Date()): number | null {
  const ahead = (forecast.hours ?? []).filter(hour => new Date(hour.start).getTime() > now.getTime() - 60 * 60 * 1000).slice(0, PATIO_HOURS);
  if (ahead.length < PATIO_HOURS) return null;
  const wet = /rain|shower|drizzle|thunder|t-storm|snow|sleet|hail|flurr/i;
  const nice = ahead.every(hour => hour.temperature >= 60 && hour.temperature <= 88 && !wet.test(hour.summary));
  return nice ? ahead[0].temperature : null;
}

const BODY_MAX = 170;

// The push about a warning: what to do, if the Weather Service says; else
// what it is and how long. One sentence.
export function warningBody(alert: WeatherAlert): string {
  const text = (alert.instruction ?? alert.headline ?? alert.description ?? alert.event).replace(/\s+/g, ' ').trim();
  const first = text.match(/^.+?[.!](?=\s|$)/)?.[0] ?? text;
  return first.length <= BODY_MAX ? first : `${first.slice(0, BODY_MAX - 1).replace(/\s+\S*$/, '')}…`;
}
