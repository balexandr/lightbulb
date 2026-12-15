import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { CITY_REGIONS, Region } from '@/constants/newsConfig';
import { Forecast } from '@/utils/weather';
import { logger } from '@/utils/logger';
import { getApiBaseUrl } from '@/utils/networkUtils';

// The forecast changes hourly and warnings sooner: ask again when the app
// comes back after ten minutes.
const REFRESH_MS = 10 * 60 * 1000;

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
    const load = async () => {
      if (Date.now() - loadedAt < REFRESH_MS) return;
      try {
        const response = await fetch(`${getApiBaseUrl()}/api/weather?region=${region}`);
        if (!response.ok) throw new Error(`Weather request failed (${response.status})`);
        const forecast: Forecast = await response.json();
        if (!current) return;
        loadedAt = Date.now();
        const ready = { ...forecast, days: forecast.days ?? [], alerts: forecast.alerts ?? [] };
        latest.set(region, ready);
        setState({ status: 'ready', forecast: ready });
      } catch (error: any) {
        logger.info('Could not load the weather:', error?.message);
        if (current) setState(before => (before.status === 'ready' ? before : { status: 'failed' }));
      }
    };
    const known = latest.get(region);
    setState(known ? { status: 'ready', forecast: known } : { status: 'loading' });
    load();
    const subscription = AppState.addEventListener('change', next => next === 'active' && load());
    return () => {
      current = false;
      subscription.remove();
    };
  }, [wanted, region]);

  return state;
}
