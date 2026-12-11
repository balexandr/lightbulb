import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, Platform } from 'react-native';

import { logger } from '@/utils/logger';

import { PreferenceBucket } from './preferencesService';

export type AiConsent = 'allowed' | 'denied';

const STORAGE_KEY = '@lightbulb_ai_consent';

export const NOTHING_SHARED: PreferenceBucket = { age: 'unspecified', stance: 'unspecified', region: 'unspecified', gender: 'unspecified' };

// Apple's guideline 5.1.2(i): personal data may go to a third-party AI only
// after a clear yes. Until then every explanation is a general one.
class AiConsentService {
  // null until the reader has answered.
  async get(): Promise<AiConsent | null> {
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEY);
      return stored === 'allowed' || stored === 'denied' ? stored : null;
    } catch (error) {
      logger.error('Error loading AI consent:', error);
      return null;
    }
  }

  async set(consent: AiConsent): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEY, consent);
  }

  // What may be sent to the AI for this reader.
  async sharedBucket(own: PreferenceBucket): Promise<PreferenceBucket> {
    return (await this.get()) === 'allowed' ? own : NOTHING_SHARED;
  }

  // Asks once, and only a reader who has set something to share.
  async askIfNeeded(own: PreferenceBucket): Promise<void> {
    const details = describeShared(own);
    if (!details || (await this.get()) !== null) return;
    const answer = await this.ask(details);
    if (!answer) return;
    try {
      await this.set(answer);
    } catch (error) {
      // Not saved, so nothing is shared, and they're asked again next time.
      logger.error('Error saving AI consent:', error);
    }
  }

  private ask(details: string): Promise<AiConsent | null> {
    const title = 'Personalize explanations with AI?';
    const message =
      `To explain how stories affect you, Lightbulb would send your ${details} to our AI provider, Anthropic. ` +
      'Never your name or address.\n\n' +
      'If you say no, you still get general explanations. You can change this anytime in Preferences.';
    return new Promise(resolve => {
      // Alert does nothing on web.
      if (Platform.OS === 'web') {
        resolve(window.confirm(`${title}\n\n${message}`) ? 'allowed' : 'denied');
        return;
      }
      Alert.alert(
        title,
        message,
        [
          { text: "Don't Allow", style: 'cancel', onPress: () => resolve('denied') },
          { text: 'Allow', onPress: () => resolve('allowed') },
        ],
        { onDismiss: () => resolve(null) }
      );
    });
  }
}

// "city, age range, and political leaning", or null with nothing set.
function describeShared(own: PreferenceBucket): string | null {
  const parts = [
    own.region !== 'unspecified' && 'city or region',
    own.age !== 'unspecified' && 'age range',
    own.gender !== 'unspecified' && 'gender',
    own.stance !== 'unspecified' && 'political leaning',
  ].filter((part): part is string => !!part);
  if (parts.length === 0) return null;
  if (parts.length < 3) return parts.join(' and ');
  return `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}`;
}

export const aiConsentService = new AiConsentService();
