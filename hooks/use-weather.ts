import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { CITY_REGIONS, Region } from '@/constants/newsConfig';
import { Forecast } from '@/utils/weather';
import { logger } from '@/utils/logger';
import { getApiBaseUrl } from '@/utils/networkUtils';
import { fetchAndSave, readSaved } from '@/utils/savedFetch';

// The forecast changes hourly and warnings sooner: ask again when the app
// comes back after ten minutes.
const REFRESH_MS = 10 * 60 * 1000;
// A forecast this recent still says roughly what it's like out, so it's
// shown at once while the server (which sleeps when idle) wakes up.
const SAVED_MAX_AGE_MS = 3 * 60 * 60 * 1000;
// One more try when the first fails, so a slow wake doesn't leave the
// header empty until the app is reopened.
const RETRY_MS = 30 * 1000;

// The last forecast, so the weather sheet opens already filled in.
const latest = new Map<string, Forecast>();

export type WeatherState = { status: 'loading' } | { status: 'ready'; forecast: Forecast } | { status: 'failed' };

// The weather where the reader lives, fetched once the page is wanted.
export function useWeather(wanted: boolean, region: Region | 'unspecified'): WeatherState {
  const [state, setState] = useState<WeatherState>(() => {
    const known = latest.get(region);
    return known ? { status: 'ready', forecast: known } : { status: 'loading' };
  });

  useEffect(() => {
    if (!wanted || !CITY_REGIONS.includes(region as Region)) return;
    let current = true;
    let loadedAt = 0;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const key = `weather:${region}`;
    const load = async (again = true) => {
      if (Date.now() - loadedAt < REFRESH_MS) return;
      try {
        const forecast = await fetchAndSave<Forecast>(key, `${getApiBaseUrl()}/api/weather?region=${region}`);
        if (!current) return;
        loadedAt = Date.now();
        const ready = { ...forecast, days: forecast.days ?? [], alerts: forecast.alerts ?? [] };
        latest.set(region, ready);
        setState({ status: 'ready', forecast: ready });
      } catch (error: any) {
        logger.info('Could not load the weather:', error?.message);
        if (!current) return;
        setState(before => (before.status === 'ready' ? before : { status: 'failed' }));
        if (again) retry = setTimeout(() => load(false), RETRY_MS);
      }
    };
    const known = latest.get(region);
    setState(known ? { status: 'ready', forecast: known } : { status: 'loading' });
    if (!known) {
      readSaved<Forecast>(key, SAVED_MAX_AGE_MS).then(saved => {
        if (current && saved) setState(before => (before.status === 'ready' ? before : { status: 'ready', forecast: { ...saved, days: saved.days ?? [], alerts: saved.alerts ?? [] } }));
      });
    }
    load();
    const subscription = AppState.addEventListener('change', next => next === 'active' && load());
    return () => {
      current = false;
      clearTimeout(retry);
      subscription.remove();
    };
  }, [wanted, region]);

  return state;
}
