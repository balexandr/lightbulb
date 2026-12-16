import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';

import { CITY_CENTERS } from '@/constants/cityCenters';
import { Region } from '@/constants/newsConfig';
import { milesBetween, Spot } from '@/utils/distance';
import { logger } from '@/utils/logger';

// The reader's neighborhood ("Fishtown"), typed in Preferences, so "nearest
// first" works without the phone's location. Kept only on the phone; the
// name is looked up once with Apple's geocoder.

const STORAGE_KEY = '@lightbulb_home_spot';
// A match this far past the city's circle is some other Fishtown.
const SLACK_MILES = 10;

export interface HomeSpot extends Spot {
  name: string;
  region: Region;
}

export type FindResult = { status: 'found'; spot: HomeSpot } | { status: 'not-found' } | { status: 'unavailable' };

const listeners = new Set<(spot: HomeSpot | null) => void>();

export const homeSpot = {
  async get(): Promise<HomeSpot | null> {
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEY);
      return stored ? (JSON.parse(stored) as HomeSpot) : null;
    } catch (error) {
      logger.error('Error loading the neighborhood:', error);
      return null;
    }
  },

  async set(spot: HomeSpot | null): Promise<void> {
    if (spot) await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(spot));
    else await AsyncStorage.removeItem(STORAGE_KEY);
    listeners.forEach(listener => listener(spot));
  },

  subscribe(listener: (spot: HomeSpot | null) => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  // Looks the name up in the reader's city; a place outside it doesn't count.
  async find(name: string, region: Region, cityLabel: string): Promise<FindResult> {
    const center = CITY_CENTERS[region];
    const typed = name.trim();
    if (!typed || !center) return { status: 'not-found' };
    let found: Location.LocationGeocodedLocation[];
    try {
      found = await Location.geocodeAsync(`${typed}, ${cityLabel}`);
    } catch (error) {
      logger.error('Cannot look up the neighborhood:', error);
      return { status: 'unavailable' };
    }
    const match = found.find(place => milesBetween(center, { lat: place.latitude, lng: place.longitude }) <= center.miles + SLACK_MILES);
    if (!match) return { status: 'not-found' };
    return { status: 'found', spot: { name: typed, region, lat: match.latitude, lng: match.longitude } };
  },
};
