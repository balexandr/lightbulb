import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { CITY_REGIONS, Region } from '@/constants/newsConfig';
import { GoingOut } from '@/utils/goingOut';
import { logger } from '@/utils/logger';
import { getApiBaseUrl } from '@/utils/networkUtils';
import { fetchAndSave, readSaved } from '@/utils/savedFetch';

// Listings change slowly; the server keeps them for hours anyway.
const REFRESH_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
// Old enough to still be worth showing offline; past dates are hidden anyway.
const SAVED_MAX_AGE_MS = 3 * DAY_MS;

export type GoingOutState = { status: 'loading' } | { status: 'ready'; listings: GoingOut } | { status: 'failed' };

// What's on in the reader's city, fetched once the page is wanted.
export function useGoingOut(wanted: boolean, region: Region | 'unspecified'): GoingOutState {
  const [state, setState] = useState<GoingOutState>({ status: 'loading' });

  useEffect(() => {
    if (!wanted || !CITY_REGIONS.includes(region as Region)) return;
    let current = true;
    const key = `going-out:${region}`;
    let loadedAt = 0;
    const load = async () => {
      if (Date.now() - loadedAt < REFRESH_MS) return;
      try {
        const listings = await fetchAndSave<GoingOut>(key, `${getApiBaseUrl()}/api/going-out?region=${region}`);
        if (!current) return;
        loadedAt = Date.now();
        setState({ status: 'ready', listings: { ...listings, events: listings.events ?? [] } });
      } catch (error: any) {
        logger.info('Could not load Going Out:', error?.message);
        if (current) setState(before => (before.status === 'ready' ? before : { status: 'failed' }));
      }
    };
    setState({ status: 'loading' });
    // The last copy at once, while the fresh one comes.
    readSaved<GoingOut>(key, SAVED_MAX_AGE_MS).then(listings => {
      if (current && listings) setState(before => (before.status === 'ready' ? before : { status: 'ready', listings: { ...listings, events: listings.events ?? [] } }));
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
