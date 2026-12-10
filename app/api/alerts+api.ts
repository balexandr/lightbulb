import { CITY_REGIONS, Region } from '@/constants/newsConfig';
import { alertSecret, getAlertStore, isAlertToken } from '@/utils/alertStore';
import { getClientIp } from '@/utils/clientIp';
import { RateLimiter } from '@/utils/rateLimiter';

// Turns the morning alert on for a phone (token + city), or off
// (region: null).
const rateLimiter = new RateLimiter(10, 60 * 1000);

export async function POST(request: Request): Promise<Response> {
  const rateLimit = rateLimiter.check(getClientIp(request));
  if (rateLimit.limited) {
    return Response.json(
      { error: 'Too many requests. Please try again shortly.' },
      { status: 429, headers: { 'Retry-After': String(rateLimit.retryAfterSeconds) } }
    );
  }

  let body: { token?: unknown; region?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid request body.' }, { status: 400 });
  }
  if (!isAlertToken(body?.token)) {
    return Response.json({ error: 'A valid token is required.' }, { status: 400 });
  }
  if (body.region !== null && !CITY_REGIONS.includes(body.region as Region)) {
    return Response.json({ error: 'region must be a city, or null to turn alerts off.' }, { status: 400 });
  }

  const store = getAlertStore();
  // Turning off always works; turning on needs something that will send.
  if (!store || (body.region !== null && !alertSecret())) {
    return Response.json({ error: 'Alerts are not set up on this server.' }, { status: 503 });
  }
  try {
    if (body.region === null) {
      await store.unsubscribe([body.token]);
    } else if (!(await store.subscribe(body.token, body.region as Region))) {
      return Response.json({ error: 'Alerts are full.' }, { status: 503 });
    }
    return Response.json({ ok: true });
  } catch (error) {
    console.error('Saving an alert subscription failed:', error);
    return Response.json({ error: 'Could not save that.' }, { status: 502 });
  }
}
