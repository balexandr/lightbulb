import { Alert, Platform, Share } from 'react-native';

import { logger } from '@/utils/logger';

// Opens the phone's share sheet. Browsers without one copy the text.
export async function shareText(message: string): Promise<void> {
  if (Platform.OS === 'web' && typeof navigator.share !== 'function') {
    try {
      await navigator.clipboard.writeText(message);
      window.alert('Copied. Paste it into a text message.');
    } catch (error) {
      logger.error('Error copying:', error);
      window.alert("This browser can't share. Try it on your phone.");
    }
    return;
  }
  try {
    await Share.share({ message });
  } catch (error: any) {
    // A browser's way of saying the reader changed their mind.
    if (error?.name === 'AbortError') return;
    logger.error('Error sharing:', error);
    if (Platform.OS !== 'web') Alert.alert("Couldn't share that", 'Please try again.');
  }
}
