import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { CITY_REGIONS, Region } from '@/constants/newsConfig';
import { logger } from '@/utils/logger';
import { getApiBaseUrl } from '@/utils/networkUtils';

import { preferencesService } from './preferencesService';

// The morning alert, opt-in. With a city set, the server sends one real
// local story (app/api/send-alerts+api.ts); for that it keeps this phone's
// alert id and city. Without a city, or when the server or push isn't
// available, it falls back to a plain on-device reminder.
const ENABLED_KEY = '@lightbulb_daily_digest_enabled';
// What the server currently holds for this phone.
const REGISTERED_KEY = '@lightbulb_morning_alert';
// Re-register this often, so the server can tell a live phone from a dead
// one (it forgets a phone after 60 days).
const REFRESH_MS = 7 * 24 * 60 * 60 * 1000;
// Its own id, so replacing it never touches deadline reminders.
const MORNING_REMINDER_ID = 'morning-reminder';
const DEADLINE_CHANNEL_ID = 'deadlines';
const DIGEST_HOUR = 8;
const DIGEST_MINUTE = 0;
const ANDROID_CHANNEL_ID = 'daily-digest';

interface Registration {
  token: string;
  region: Region;
  at: number;
}

// 'ok' covers both directions - the requested on/off state was applied
// successfully. Only enabling can actually fail (permission or platform).
export type SetDigestOutcome = 'ok' | 'permission-denied' | 'unsupported';

// Local scheduled notifications don't have official web support (Expo's
// own guidance: web push isn't supported, and this API's web behavior is
// unofficial/partial) - native-only, same platform split as expo-speech's
// briefing playback (§17.3).
function isSupported(): boolean {
  return Platform.OS !== 'web';
}

// Required once, before any notification can display - without it,
// foreground delivery silently does nothing on some platforms. Safe to
// call at module load since it only registers a handler, no permission
// prompt or user-visible effect happens here.
if (isSupported()) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

class NotificationService {
  isSupported(): boolean {
    return isSupported();
  }

  async isDailyDigestEnabled(): Promise<boolean> {
    const stored = await AsyncStorage.getItem(ENABLED_KEY);
    return stored === 'true';
  }

  async setDailyDigestEnabled(enabled: boolean): Promise<SetDigestOutcome> {
    if (!isSupported()) {
      return 'unsupported';
    }

    if (!enabled) {
      await AsyncStorage.setItem(ENABLED_KEY, 'false');
      await this.sync();
      return 'ok';
    }

    const granted = await this.requestPermission();
    if (!granted) {
      await AsyncStorage.setItem(ENABLED_KEY, 'false');
      return 'permission-denied';
    }

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
        name: 'Morning alert',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    await AsyncStorage.setItem(ENABLED_KEY, 'true');
    await this.sync();
    return 'ok';
  }

  private syncing: Promise<void> = Promise.resolve();

  // Makes the server and the on-device reminder match the reader's
  // setting and city. Runs whenever Home comes into view, so a new city is
  // picked up and a failed turn-off is tried again. One at a time, so a
  // quick on-off can't finish in the wrong order.
  sync(): Promise<void> {
    if (!isSupported()) return Promise.resolve();
    this.syncing = this.syncing.then(() =>
      this.runSync().catch(error => logger.info('Morning alert sync failed:', error?.message))
    );
    return this.syncing;
  }

  private async runSync(): Promise<void> {
    const enabled = await this.isDailyDigestEnabled();
    const location = (await preferencesService.getPreferences()).location;
    const city = enabled && location && CITY_REGIONS.includes(location) ? location : null;
    const saved = await this.getRegistration();

    if (saved && !city) {
      await this.unregister(saved);
    }
    const alerted = city ? await this.register(city, saved) : false;

    // Cancel first so a second daily trigger never stacks on the first.
    await Notifications.cancelScheduledNotificationAsync(MORNING_REMINDER_ID);
    if (enabled && !alerted) {
      await Notifications.scheduleNotificationAsync({
        identifier: MORNING_REMINDER_ID,
        content: {
          title: 'Your morning news is ready',
          body: "Open Lightbulb to see what's happening today.",
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: DIGEST_HOUR,
          minute: DIGEST_MINUTE,
          channelId: Platform.OS === 'android' ? ANDROID_CHANNEL_ID : undefined,
        },
      });
    }
  }

  private async getRegistration(): Promise<Registration | null> {
    const raw = await AsyncStorage.getItem(REGISTERED_KEY);
    return raw ? JSON.parse(raw) : null;
  }

  // True when the server will alert this phone.
  private async register(region: Region, saved: Registration | null): Promise<boolean> {
    if (saved && saved.region === region && Date.now() - saved.at < REFRESH_MS) return true;
    try {
      const projectId = Constants.expoConfig?.extra?.eas?.projectId;
      const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
      if (saved && saved.token !== token) await this.post(saved.token, null);
      await this.post(token, region);
      const registration: Registration = { token, region, at: Date.now() };
      await AsyncStorage.setItem(REGISTERED_KEY, JSON.stringify(registration));
      return true;
    } catch (error: any) {
      logger.info('Could not set up the morning alert:', error?.message);
      // A refresh that failed still leaves the old one standing.
      return saved?.region === region;
    }
  }

  private async unregister(saved: Registration): Promise<void> {
    try {
      await this.post(saved.token, null);
      await AsyncStorage.removeItem(REGISTERED_KEY);
    } catch (error: any) {
      // Kept, so the next sync tries again.
      logger.info('Could not turn off the morning alert yet:', error?.message);
    }
  }

  private async post(token: string, region: Region | null): Promise<void> {
    const response = await fetch(`${getApiBaseUrl()}/api/alerts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, region }),
    });
    if (!response.ok) throw new Error(`Alerts request failed (${response.status})`);
  }

  // A one-time, on-device reminder (services/deadlineService.ts).
  async scheduleReminder(title: string, body: string, at: Date): Promise<{ id: string } | 'permission-denied' | 'unsupported'> {
    if (!isSupported()) return 'unsupported';
    if (!(await this.requestPermission())) return 'permission-denied';
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(DEADLINE_CHANNEL_ID, {
        name: 'Deadline reminders',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }
    const id = await Notifications.scheduleNotificationAsync({
      content: { title, body },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: at,
        channelId: Platform.OS === 'android' ? DEADLINE_CHANNEL_ID : undefined,
      },
    });
    return { id };
  }

  async cancelReminder(id: string): Promise<void> {
    if (isSupported()) await Notifications.cancelScheduledNotificationAsync(id);
  }

  private async requestPermission(): Promise<boolean> {
    try {
      const existing = await Notifications.getPermissionsAsync();
      if (existing.granted) {
        return true;
      }
      const requested = await Notifications.requestPermissionsAsync();
      return requested.granted;
    } catch (error) {
      logger.error('Error requesting notification permission:', error);
      return false;
    }
  }
}

export const notificationService = new NotificationService();
