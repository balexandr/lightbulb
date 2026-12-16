import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';
import { Linking } from 'react-native';

import { HomeSpot, homeSpot } from '@/services/homeSpot';
import { RegionBucket } from '@/services/preferencesService';
import { Spot } from '@/utils/distance';
import { logger } from '@/utils/logger';

const STORAGE_KEY = '@lightbulb_nearest_first';
// A reader across town an hour ago is close enough to sort by.
const FRESH_MS = 60 * 60 * 1000;

export interface Nearby {
  // The reader wants the closest first.
  on: boolean;
  // Where they are, once known (and only while on).
  here: Spot | null;
  // Their neighborhood from Preferences, which stands in for the phone's location.
  neighborhood: string | null;
  // The same, with where it is, for the neighborhood's own page.
  home: HomeSpot | null;
  // They said no to the phone's location: the switch sends them to Settings.
  denied: boolean;
  toggle: () => void;
}

async function whereAmI(): Promise<Spot | null> {
  try {
    const last = await Location.getLastKnownPositionAsync({ maxAge: FRESH_MS });
    const found = last ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    return { lat: found.coords.latitude, lng: found.coords.longitude };
  } catch (error) {
    logger.error('Cannot find the location:', error);
    return null;
  }
}

const remember = (on: boolean) => AsyncStorage.setItem(STORAGE_KEY, on ? '1' : '0').catch(() => {});

// "Nearest first": off until the reader turns it on. A neighborhood set in
// Preferences is used as is; otherwise the phone asks for its location,
// only then. Either way, where they are stays on the phone.
export function useNearby(region: RegionBucket): Nearby {
  const [wanted, setWanted] = useState(false);
  const [gps, setGps] = useState<Spot | null>(null);
  const [saved, setSaved] = useState<HomeSpot | null>(null);
  const [denied, setDenied] = useState(false);
  const spot = saved?.region === region ? saved : null;

  // Turned on before: find them again, without asking again.
  useEffect(() => {
    let live = true;
    (async () => {
      const [stored, home] = await Promise.all([AsyncStorage.getItem(STORAGE_KEY), homeSpot.get()]);
      if (!live) return;
      setSaved(home);
      if (stored !== '1') return;
      setWanted(true);
      if (home?.region === region) return;
      const { granted } = await Location.getForegroundPermissionsAsync();
      if (!granted) {
        if (live) setDenied(true);
        return;
      }
      const found = await whereAmI();
      if (live) setGps(found);
    })().catch(error => logger.error('Error loading nearest first:', error));
    return () => {
      live = false;
    };
    // Once: a later city change keeps the GPS fix and checks the neighborhood's city.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Saving a neighborhood means "sort by it": turn it on.
  useEffect(
    () =>
      homeSpot.subscribe(home => {
        setSaved(home);
        if (home) {
          setWanted(true);
          remember(true);
        }
      }),
    []
  );

  const toggle = useCallback(() => {
    if (wanted) {
      setWanted(false);
      remember(false);
      return;
    }
    if (spot || gps) {
      setWanted(true);
      remember(true);
      return;
    }
    (async () => {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setDenied(true);
        // Asked once already: only Settings can change it now.
        if (!permission.canAskAgain) Linking.openSettings().catch(() => {});
        return;
      }
      setDenied(false);
      setWanted(true);
      remember(true);
      setGps(await whereAmI());
    })().catch(error => logger.error('Error turning on nearest first:', error));
  }, [wanted, spot, gps]);

  const here = spot ?? gps;
  return { on: wanted, here: wanted ? here : null, neighborhood: spot?.name ?? null, home: spot, denied: denied && !spot, toggle };
}
