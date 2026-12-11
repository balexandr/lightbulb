import * as Speech from 'expo-speech';

const mockNative = {
  isVoiceReady: jest.fn(),
  prepareVoice: jest.fn(),
  playVoice: jest.fn(),
  stopVoice: jest.fn(),
};
jest.mock('expo-modules-core', () => ({
  ...jest.requireActual('expo-modules-core'),
  requireOptionalNativeModule: (name: string) =>
    name === 'LightbulbAudio'
      ? {
          isVoiceReady: (...args: unknown[]) => mockNative.isVoiceReady(...args),
          prepareVoice: (...args: unknown[]) => mockNative.prepareVoice(...args),
          playVoice: (...args: unknown[]) => mockNative.playVoice(...args),
          stopVoice: (...args: unknown[]) => mockNative.stopVoice(...args),
        }
      : null,
}));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));

// eslint-disable-next-line import/first
import { speakBriefing, stopBriefing } from './briefingVoice';

const speak = Speech.speak as jest.Mock;
const briefing = { script: 'Good morning.', voiceTokens: [[1, 2]] };

beforeEach(() => {
  jest.resetAllMocks();
  speak.mockImplementation((_script, options) => options.onDone());
  mockNative.prepareVoice.mockResolvedValue(undefined);
});

describe('speakBriefing', () => {
  it('uses the nice voice once it is on the phone', async () => {
    mockNative.isVoiceReady.mockReturnValue(true);
    mockNative.playVoice.mockResolvedValue(true);

    await speakBriefing(briefing);

    expect(mockNative.playVoice).toHaveBeenCalledWith([[1, 2]], expect.stringMatching(/^[0-9a-f]{64}$/));
    expect(speak).not.toHaveBeenCalled();
  });

  it("uses the phone's voice while the nice one downloads", async () => {
    mockNative.isVoiceReady.mockReturnValue(false);
    mockNative.prepareVoice.mockReturnValue(new Promise(() => {}));

    await speakBriefing(briefing);

    expect(mockNative.prepareVoice).toHaveBeenCalledWith(expect.stringContaining('/api/voice'), expect.any(String));
    expect(speak).toHaveBeenCalled();
  });

  it("falls back to the phone's voice when the nice one breaks", async () => {
    mockNative.isVoiceReady.mockReturnValue(true);
    mockNative.playVoice.mockRejectedValue(new Error('broken'));

    await speakBriefing(briefing);

    expect(speak).toHaveBeenCalledWith('Good morning.', expect.anything());
  });

  it("uses the phone's voice, downloading nothing, when the server sent no sounds", async () => {
    await speakBriefing({ script: 'Good morning.' });

    expect(mockNative.prepareVoice).not.toHaveBeenCalled();
    expect(speak).toHaveBeenCalled();
  });

  it('stops both voices', async () => {
    await stopBriefing();

    expect(mockNative.stopVoice).toHaveBeenCalled();
    expect(Speech.stop).toHaveBeenCalled();
  });
});
