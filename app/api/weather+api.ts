import { CITY_CENTERS } from '@/constants/cityCenters';
import { CITY_REGIONS, Region } from '@/constants/newsConfig';
import { AlertFeature, Forecast, ForecastPeriod, fromAlerts, fromForecast, fromHourly, WeatherAlert, WeatherDay, WeatherHour } from '@/utils/weather';
import { getClientIp } from '@/utils/clientIp';
import { RateLimiter } from '@/utils/rateLimiter';
import { createSharedCache } from '@/utils/sharedCache';

// The week's weather and any warnings for a city, from the National
// Weather Service (free, no key; it asks only for a User-Agent saying who's
// calling). Fetched for every reader at once and kept a while. The app
// says which city, and nothing else.

const rateLimiter = new RateLimiter(60, 10 * 60 * 1000);

// Where a city's forecast lives never changes.
const GRID_MS = 30 * 24 * 60 * 60 * 1000;
const FORECAST_MS = 60 * 60 * 1000;
// Warnings can't wait long.
const ALERTS_MS = 5 * 60 * 1000;
const TIMEOUT_MS = 10000;
const HEADERS = { 'User-Agent': 'Lightbulb News App/1.0 (getlightbulb.app)', Accept: 'application/geo+json' };

interface Grid {
  forecast: string;
  hourly?: string;
}
interface Outlook {
  days: WeatherDay[];
  hours?: WeatherHour[];
  updated?: string;
}

const gridCache = createSharedCache<Grid>('weather:grid:', GRID_MS, 50);
const forecastCache = createSharedCache<Outlook>('weather:forecast:', FORECAST_MS, 50);
const alertsCache = createSharedCache<WeatherAlert[]>('weather:alerts:', ALERTS_MS, 50);
const inFlight = new Map<string, Promise<unknown>>();

function once<T>(key: string, load: () => Promise<T>): Promise<T> {
  let loading = inFlight.get(key) as Promise<T> | undefined;
  if (!loading) {
    loading = load().finally(() => inFlight.delete(key));
    inFlight.set(key, loading);
  }
  return loading;
}

const point = (region: Region) => {
  const center = CITY_CENTERS[region]!;
  return `${center.lat.toFixed(4)},${center.lng.toFixed(4)}`;
};

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`The Weather Service answered ${response.status} for ${new URL(url).pathname}`);
  return response.json();
}

const isWeatherService = (url: string | undefined): url is string => !!url?.startsWith('https://api.weather.gov/');

async function grid(region: Region): Promise<Grid> {
  const cached = await gridCache.get(region);
  if (cached) return cached;
  const body = await getJson<{ properties?: { forecast?: string; forecastHourly?: string } }>(`https://api.weather.gov/points/${point(region)}`);
  const { forecast, forecastHourly } = body.properties ?? {};
  if (!isWeatherService(forecast)) throw new Error(`No forecast for ${region}`);
  const found = { forecast, ...(isWeatherService(forecastHourly) ? { hourly: forecastHourly } : {}) };
  await gridCache.set(region, found);
  return found;
}

type Periods = { properties?: { periods?: ForecastPeriod[]; updateTime?: string } };

async function fetchForecast(region: Region): Promise<Outlook | null> {
  const cached = await forecastCache.get(region);
  if (cached) return cached;
  return once(`forecast:${region}`, async () => {
    try {
      const urls = await grid(region);
      const [daily, hourly] = await Promise.all([
        getJson<Periods>(urls.forecast),
        // The hour's weather is a nicety: the week stands without it.
        urls.hourly ? getJson<Periods>(urls.hourly).catch(error => (console.error(`Hourly forecast failed for ${region}:`, error), null)) : null,
      ]);
      const days = fromForecast(daily.properties?.periods ?? []);
      if (!days.length) return null;
      const hours = fromHourly(hourly?.properties?.periods ?? []);
      const outlook: Outlook = { days, ...(hours.length ? { hours } : {}), ...(daily.properties?.updateTime ? { updated: daily.properties.updateTime } : {}) };
      await forecastCache.set(region, outlook);
      return outlook;
    } catch (error) {
      console.error(`Forecast failed for ${region}:`, error);
      return null;
    }
  });
}

async function fetchAlerts(region: Region): Promise<WeatherAlert[]> {
  const cached = await alertsCache.get(region);
  if (cached) return cached;
  return once(`alerts:${region}`, async () => {
    try {
      const body = await getJson<{ features?: AlertFeature[] }>(`https://api.weather.gov/alerts/active?point=${point(region)}`);
      const alerts = fromAlerts(body.features ?? []);
      await alertsCache.set(region, alerts);
      return alerts;
    } catch (error) {
      console.error(`Weather alerts failed for ${region}:`, error);
      return [];
    }
  });
}

export async function GET(request: Request): Promise<Response> {
  const rateLimit = rateLimiter.check(getClientIp(request));
  if (rateLimit.limited) {
    return Response.json({ error: 'Too many requests.' }, { status: 429, headers: { 'Retry-After': String(rateLimit.retryAfterSeconds) } });
  }
  const region = new URL(request.url).searchParams.get('region') as Region;
  if (!CITY_REGIONS.includes(region) || !CITY_CENTERS[region]) {
    return Response.json({ error: 'A known city is required.' }, { status: 400 });
  }
  const [forecast, alerts] = await Promise.all([fetchForecast(region), fetchAlerts(region)]);
  if (!forecast && !alerts.length) return Response.json({ error: 'The Weather Service is not answering.' }, { status: 502 });
  const answer: Forecast = { days: forecast?.days ?? [], alerts, ...(forecast?.hours ? { hours: forecast.hours } : {}), ...(forecast?.updated ? { updated: forecast.updated } : {}) };
  return Response.json(answer);
}
