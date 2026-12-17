import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { CITY_REGIONS, Region } from '@/constants/newsConfig';
import { FoodAndDrink } from '@/utils/food';
import { logger } from '@/utils/logger';
import { getApiBaseUrl } from '@/utils/networkUtils';
import { fetchAndSave, readSaved } from '@/utils/savedFetch';

// Listings change slowly; the server keeps them for hours anyway.
const REFRESH_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
// Old enough to still be worth showing offline; past dates are hidden anyway.
const SAVED_MAX_AGE_MS = 7 * DAY_MS;

export type FoodState = { status: 'loading' } | { status: 'ready'; listings: FoodAndDrink } | { status: 'failed' };

// The reader's city's food news and picks, fetched once the page is wanted.
export function useFood(wanted: boolean, region: Region | 'unspecified'): FoodState {
  const [state, setState] = useState<FoodState>({ status: 'loading' });

  useEffect(() => {
    if (!wanted || !CITY_REGIONS.includes(region as Region)) return;
    let current = true;
    const key = `food:${region}`;
    let loadedAt = 0;
    const load = async () => {
      if (Date.now() - loadedAt < REFRESH_MS) return;
      try {
        const listings = await fetchAndSave<FoodAndDrink>(key, `${getApiBaseUrl()}/api/food?region=${region}`);
        if (!current) return;
        loadedAt = Date.now();
        setState({ status: 'ready', listings: { picks: listings.picks ?? [], stories: listings.stories ?? [] } });
      } catch (error: any) {
        logger.info('Could not load Food & Drink:', error?.message);
        if (current) setState(before => (before.status === 'ready' ? before : { status: 'failed' }));
      }
    };
    setState({ status: 'loading' });
    // The last copy at once, while the fresh one comes.
    readSaved<FoodAndDrink>(key, SAVED_MAX_AGE_MS).then(listings => {
      if (current && listings) setState(before => (before.status === 'ready' ? before : { status: 'ready', listings: { picks: listings.picks ?? [], stories: listings.stories ?? [] } }));
    });
    load();
    const subscription = AppState.addEventListener('change', next => next === 'active' && load());
    return () => {
      current = false;
      subscription.remove();
    };
  }, [wanted, region]);

  return state;
}
