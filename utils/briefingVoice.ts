import { requireOptionalNativeModule } from 'expo-modules-core';
import * as Speech from 'expo-speech';

import { Briefing } from '@/services/briefingService';
import { logger } from '@/utils/logger';
import { getApiBaseUrl } from '@/utils/networkUtils';

// The fingerprint of the file app/api/voice+api.ts points to.
const VOICE_SHA256 = '97fa049297e800f3ebe79981412ae347c7f13fc8318d845479ea268c3a2a4088';

// iPhone only; elsewhere, and in builds from before it existed, the phone's
// own voice reads the briefing.
const native = requireOptionalNativeModule<{
  isVoiceReady?(sha256: string): boolean;
  prepareVoice?(url: string, sha256: string): Promise<void>;
  playVoice?(sentences: number[][], sha256: string): Promise<boolean>;
  stopVoice?(): Promise<void>;
}>('LightbulbAudio');

function speakWithPhoneVoice(script: string): Promise<void> {
  return new Promise(resolve => {
    Speech.speak(script, {
      onDone: () => resolve(),
      onStopped: () => resolve(),
      onError: error => {
        logger.error('Error speaking briefing:', error);
        resolve();
      },
    });
  });
}

// Resolves when the briefing ends, however it ends.
export async function speakBriefing({ script, voiceTokens }: Briefing): Promise<void> {
  if (voiceTokens && native?.playVoice && native.isVoiceReady && native.prepareVoice) {
    if (native.isVoiceReady(VOICE_SHA256)) {
      try {
        await native.playVoice(voiceTokens, VOICE_SHA256);
        return;
      } catch (error) {
        logger.error('Could not use the briefing voice:', error);
      }
    } else {
      // For next time. This briefing doesn't wait for it.
      native.prepareVoice(`${getApiBaseUrl()}/api/voice`, VOICE_SHA256).catch(error => {
        logger.info('Could not download the briefing voice:', error);
      });
    }
  }
  await speakWithPhoneVoice(script);
}

export async function stopBriefing(): Promise<void> {
  await Promise.all([native?.stopVoice?.(), Speech.stop()]);
}
