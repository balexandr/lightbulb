import AsyncStorage from '@react-native-async-storage/async-storage';

import { logger } from '@/utils/logger';

// The server sleeps when no one's used it a while, and can take a good
// while to wake; past this, the reader is better off with what was saved.
const TIMEOUT_MS = 20_000;

interface Saved<T> {
  at: number;
  data: T;
}

// The last good copy, if it's not too old: shown at once, and kept when the
// network fails, so a page never goes blank for a bad signal.
export async function readSaved<T>(key: string, maxAgeMs: number, now: number = Date.now()): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null;
    const saved: Saved<T> = JSON.parse(raw);
    return now - saved.at <= maxAgeMs ? saved.data : null;
  } catch (error) {
    logger.info('Could not read saved copy:', key, error);
    return null;
  }
}

// JSON from the server, given up on after TIMEOUT_MS, and saved for next time.
export async function fetchAndSave<T>(key: string, url: string, timeoutMs: number = TIMEOUT_MS): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`Request failed (${response.status})`);
    const data: T = await response.json();
    AsyncStorage.setItem(key, JSON.stringify({ at: Date.now(), data } satisfies Saved<T>)).catch(error => logger.info('Could not save copy:', key, error));
    return data;
  } finally {
    clearTimeout(timer);
  }
}
