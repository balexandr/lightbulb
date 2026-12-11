import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

const STORAGE_KEY = '@lightbulb_today_removed';
// A day's list is made once, so a few days covers any story in it.
const KEEP_MS = 3 * 24 * 60 * 60 * 1000;

type Removed = Record<string, number>;

// Stories the reader said don't affect them, kept on the phone only.
export function useRemovedToday() {
  const [removed, setRemoved] = useState<Removed>({});

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then(saved => {
        if (!saved) return;
        const now = Date.now();
        const kept = Object.fromEntries(Object.entries(JSON.parse(saved) as Removed).filter(([, at]) => now - at < KEEP_MS));
        setRemoved(current => ({ ...kept, ...current }));
      })
      .catch(() => {});
  }, []);

  const remove = (id: string) => {
    setRemoved(current => {
      const next = { ...current, [id]: Date.now() };
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  };

  return { removed, remove };
}
