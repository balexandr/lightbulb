import { requireOptionalNativeModule } from 'expo-modules-core';

import { logger } from '@/utils/logger';

// iPhone only (modules/lightbulb-audio); elsewhere this does nothing.
const native = requireOptionalNativeModule<{ begin(): Promise<void>; end(): Promise<void> }>('LightbulbAudio');

// Lets speech be heard with the ring switch on silent.
export async function beginSpeechAudio(): Promise<void> {
  try {
    await native?.begin();
  } catch (error) {
    logger.error('Could not set up audio:', error);
  }
}

export async function endSpeechAudio(): Promise<void> {
  try {
    await native?.end();
  } catch (error) {
    logger.info('Could not release audio:', error);
  }
}
