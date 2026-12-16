import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { CITY_REGIONS, Region } from '@/constants/newsConfig';
import { FoodAndDrink } from '@/utils/food';
import { logger } from '@/utils/logger';
import { getApiBaseUrl } from '@/utils/networkUtils';

// Listings change slowly; the server keeps them for hours anyway.
const REFRESH_MS = 60 * 60 * 1000;

export type FoodState = { status: 'loading' } | { status: 'ready'; listings: FoodAndDrink } | { status: 'failed' };

// The reader's city's food news and picks, fetched once the page is wanted.
export function useFood(wanted: boolean, region: Region | 'unspecified'): FoodState {
  const [state, setState] = useState<FoodState>({ status: 'loading' });

  useEffect(() => {
    if (!wanted || !CITY_REGIONS.includes(region as Region)) return;
    let current = true;
    let loadedAt = 0;
    const load = async () => {
      if (Date.now() - loadedAt < REFRESH_MS) return;
      try {
        const response = await fetch(`${getApiBaseUrl()}/api/food?region=${region}`);
        if (!response.ok) throw new Error(`Food & Drink request failed (${response.status})`);
        const listings: FoodAndDrink = await response.json();
        if (!current) return;
        loadedAt = Date.now();
        setState({ status: 'ready', listings: { picks: listings.picks ?? [], stories: listings.stories ?? [] } });
      } catch (error: any) {
        logger.info('Could not load Food & Drink:', error?.message);
        if (current) setState(before => (before.status === 'ready' ? before : { status: 'failed' }));
      }
    };
    setState({ status: 'loading' });
    load();
    const subscription = AppState.addEventListener('change', next => next === 'active' && load());
    return () => {
      current = false;
      subscription.remove();
    };
  }, [wanted, region]);

  return state;
}
