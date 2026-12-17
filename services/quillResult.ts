import AsyncStorage from '@react-native-async-storage/async-storage';

import { logger } from '@/utils/logger';

// The reader's latest Quill finish, handed back by Quill's "Back to
// Lightbulb" button (lightbulb://quill?d=…&t=…&s=…&b=…). Only on the phone.

const STORAGE_KEY = '@lightbulb_quill_result';
const TEXT_MAX = 600;

export interface QuillResult {
  // The puzzle's day, YYYY-MM-DD (Eastern).
  date: string;
  // Quill's own share text: the grid and time.
  text: string;
  streak: number;
  best: number;
}

const listeners = new Set<(result: QuillResult | null) => void>();

const count = (value: string | null) => {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n < 100000 ? n : 0;
};

// From the link, or null when it isn't one. Anyone can open a lightbulb://
// link, so it's checked: it only ever shows on this reader's own Games page.
export function parseQuillLink(link: string): QuillResult | null {
  const match = link.match(/^(?:lightbulb:\/\/|\/)?quill\/?\?(.*)$/);
  if (!match) return null;
  const params = new URLSearchParams(match[1]);
  const date = params.get('d') ?? '';
  const text = (params.get('t') ?? '').trim().slice(0, TEXT_MAX);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !text) return null;
  return { date, text, streak: count(params.get('s')), best: count(params.get('b')) };
}

export const quillResult = {
  async get(): Promise<QuillResult | null> {
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEY);
      return stored ? (JSON.parse(stored) as QuillResult) : null;
    } catch (error) {
      logger.error('Error loading the Quill result:', error);
      return null;
    }
  },

  async set(result: QuillResult): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(result));
    listeners.forEach(listener => listener(result));
  },

  subscribe(listener: (result: QuillResult | null) => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
