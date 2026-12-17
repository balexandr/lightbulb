import AsyncStorage from '@react-native-async-storage/async-storage';

import { NewsItem } from '@/types/news';
import { logger } from '@/utils/logger';

// Stories and places the reader saved for later. Only on the phone.

const STORAGE_KEY = '@lightbulb_saved';
const MAX_SAVED = 200;

export interface SavedItem {
  // The story's or place's address: the same thing saved twice is one.
  url: string;
  kind: 'story' | 'place';
  title: string;
  // Outlet for a story; cuisine, price, or day for a place.
  detail?: string;
  savedAt: number;
  // For a story, when it was published (ms), so it opens as it was.
  publishedAt?: number;
}

const listeners = new Set<(items: SavedItem[]) => void>();
let loaded: Promise<unknown> | null = null;
let items: SavedItem[] = [];

async function load(): Promise<SavedItem[]> {
  if (!loaded) {
    loaded = AsyncStorage.getItem(STORAGE_KEY)
      .then(raw => (items = raw ? (JSON.parse(raw) as SavedItem[]).filter(item => item?.url && item.title) : []))
      .catch(error => {
        logger.error('Error loading saved items:', error);
        items = [];
      });
  }
  await loaded;
  return items;
}

async function write(next: SavedItem[]): Promise<void> {
  items = next;
  listeners.forEach(listener => listener(items));
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(items)).catch(error => logger.error('Error saving:', error));
}

export function storyToSave(item: NewsItem): Omit<SavedItem, 'savedAt'> {
  return { url: item.url, kind: 'story', title: item.title, detail: item.source.name, publishedAt: item.publishedAt.getTime() };
}

// A saved story, as the article opener wants it.
export function savedStory(item: SavedItem): NewsItem {
  let domain = '';
  try {
    domain = new URL(item.url).hostname.replace(/^www\./, '');
  } catch {}
  return {
    id: `saved-${item.url}`,
    title: item.title,
    url: item.url,
    source: { name: item.detail ?? domain, icon: '', type: 'rss' },
    publishedAt: new Date(item.publishedAt ?? item.savedAt),
    domain,
  };
}

export const saved = {
  all: load,

  // Saves it, or un-saves it if it already is. Newest first.
  async toggle(item: Omit<SavedItem, 'savedAt'>): Promise<boolean> {
    const current = await load();
    if (current.some(entry => entry.url === item.url)) {
      await write(current.filter(entry => entry.url !== item.url));
      return false;
    }
    await write([{ ...item, savedAt: Date.now() }, ...current].slice(0, MAX_SAVED));
    return true;
  },

  async remove(url: string): Promise<void> {
    const current = await load();
    await write(current.filter(entry => entry.url !== url));
  },

  subscribe(listener: (items: SavedItem[]) => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  // Tests only.
  reset() {
    loaded = null;
    items = [];
  },
};
