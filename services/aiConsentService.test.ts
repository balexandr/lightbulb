import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert } from 'react-native';

import { aiConsentService } from './aiConsentService';
import { PreferenceBucket } from './preferencesService';

const own: PreferenceBucket = { age: '25-34', region: 'philadelphia', stance: 'moderate', gender: 'woman' };
const nothing: PreferenceBucket = { age: 'unspecified', region: 'unspecified', stance: 'unspecified', gender: 'unspecified' };

function answerWith(label: string) {
  return jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    buttons?.find(button => button.text === label)?.onPress?.();
  });
}

describe('aiConsentService', () => {
  beforeEach(() => AsyncStorage.clear());
  afterEach(() => jest.restoreAllMocks());

  it('shares nothing until the reader says yes', async () => {
    expect(await aiConsentService.sharedBucket(own)).toEqual(nothing);
    await aiConsentService.set('denied');
    expect(await aiConsentService.sharedBucket(own)).toEqual(nothing);
    await aiConsentService.set('allowed');
    expect(await aiConsentService.sharedBucket(own)).toEqual(own);
  });

  it('names the AI company and exactly what is sent, and remembers a yes', async () => {
    const alert = answerWith('Allow');
    await aiConsentService.askIfNeeded({ ...own, gender: 'unspecified' });
    expect(alert.mock.calls[0][1]).toContain('your city or region, age range, and political leaning to our AI provider, Anthropic');
    expect(await aiConsentService.get()).toBe('allowed');
  });

  it('remembers a no and does not ask again', async () => {
    const alert = answerWith("Don't Allow");
    await aiConsentService.askIfNeeded(own);
    await aiConsentService.askIfNeeded(own);
    expect(await aiConsentService.get()).toBe('denied');
    expect(alert).toHaveBeenCalledTimes(1);
  });

  it('does not ask a reader with nothing to share', async () => {
    const alert = answerWith('Allow');
    await aiConsentService.askIfNeeded(nothing);
    expect(alert).not.toHaveBeenCalled();
  });

  it('shares nothing if the answer cannot be read', async () => {
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('disk'));
    expect(await aiConsentService.sharedBucket(own)).toEqual(nothing);
  });
});
