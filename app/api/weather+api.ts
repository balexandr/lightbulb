import { CITY_CENTERS } from '@/constants/cityCenters';
import { CITY_REGIONS, Region } from '@/constants/newsConfig';
import { fetchAlerts, fetchForecast } from '@/utils/serverWeather';
import { Forecast } from '@/utils/weather';
import { getClientIp } from '@/utils/clientIp';
import { RateLimiter } from '@/utils/rateLimiter';

// The week's weather and any warnings for a city (utils/serverWeather.ts).
// The app says which city, and nothing else.

const rateLimiter = new RateLimiter(60, 10 * 60 * 1000);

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
