import AsyncStorage from '@react-native-async-storage/async-storage';

import { Deadline, NewsItem } from '@/types/news';
import { daysUntil, reminderTime } from '@/utils/deadlines';
import { logger } from '@/utils/logger';

import { notificationService } from './notificationService';
import { RegionBucket } from './preferencesService';

export interface SavedDeadline extends Deadline {
  // The story's URL.
  id: string;
  item: NewsItem;
  // The reader's city when it was found - another city's deadlines stay
  // out of sight after a move.
  region: RegionBucket;
  // Set when the reader asked to be reminded.
  reminderId?: string;
  // Hidden by the reader. Kept until it passes, so it isn't added back.
  dismissed?: boolean;
}

export type ReminderOutcome = 'on' | 'off' | 'permission-denied' | 'too-late' | 'unsupported';

const STORAGE_KEY = '@lightbulb_deadlines';

// Deadlines from stories that affect the reader. On this phone only,
// reminders included.
class DeadlineService {
  // One change at a time, so two at once can't overwrite each other.
  private queue: Promise<unknown> = Promise.resolve();

  async list(region: RegionBucket): Promise<SavedDeadline[]> {
    return (await this.load()).filter(d => !d.dismissed && d.region === region);
  }

  add(found: { item: NewsItem; deadline: Deadline }[], region: RegionBucket): Promise<void> {
    return this.change(all => {
      const known = new Set(all.map(d => d.id));
      // The same deadline often turns up in two stories.
      const sameDay = (action: string, date: string) => all.some(d => d.date === date && d.region === region && overlap(d.action, action));
      for (const { item, deadline } of found) {
        if (known.has(item.url) || sameDay(deadline.action, deadline.date)) continue;
        known.add(item.url);
        all.push({ ...deadline, id: item.url, item, region });
      }
    });
  }

  dismiss(id: string): Promise<void> {
    return this.change(async all => {
      const deadline = all.find(d => d.id === id);
      if (!deadline) return;
      if (deadline.reminderId) await notificationService.cancelReminder(deadline.reminderId);
      deadline.reminderId = undefined;
      deadline.dismissed = true;
    });
  }

  toggleReminder(id: string): Promise<ReminderOutcome> {
    return this.change(async (all): Promise<ReminderOutcome> => {
      const deadline = all.find(d => d.id === id);
      if (!deadline) return 'off';
      if (deadline.reminderId) {
        await notificationService.cancelReminder(deadline.reminderId);
        deadline.reminderId = undefined;
        return 'off';
      }
      const at = reminderTime(deadline.date);
      if (!at) return 'too-late';
      const days = daysUntil(deadline.date, at);
      const result = await notificationService.scheduleReminder(days === 0 ? 'Due today' : 'Due tomorrow', deadline.action, at);
      if (typeof result !== 'object') return result;
      deadline.reminderId = result.id;
      return 'on';
    });
  }

  private change<T>(edit: (all: SavedDeadline[]) => T | Promise<T>): Promise<T> {
    const run = this.queue.then(async () => {
      const all = await this.load();
      const result = await edit(all);
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(all));
      return result;
    });
    this.queue = run.catch(error => logger.error('Error saving deadlines:', error));
    return run;
  }

  // Soonest first, without the ones that have passed.
  private async load(): Promise<SavedDeadline[]> {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      const all: SavedDeadline[] = raw ? JSON.parse(raw) : [];
      return all
        .filter(d => (daysUntil(d.date) ?? -1) >= 0)
        .map(d => ({ ...d, item: { ...d.item, publishedAt: new Date(d.item.publishedAt) } }))
        .sort((a, b) => a.date.localeCompare(b.date));
    } catch (error) {
      logger.error('Error loading deadlines:', error);
      return [];
    }
  }
}

function overlap(a: string, b: string): boolean {
  const words = (text: string) => new Set(text.toLowerCase().match(/[a-z]{4,}/g) ?? []);
  const first = words(a);
  return [...words(b)].filter(w => first.has(w)).length >= 2;
}

export const deadlineService = new DeadlineService();
