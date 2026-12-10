import { act, renderHook, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ReactNative from 'react-native';
import { ReactNode } from 'react';

import { ThemePreferenceProvider, useThemePreference } from './theme-preference';
import { useColorScheme } from './use-color-scheme';

const wrapper = ({ children }: { children: ReactNode }) => <ThemePreferenceProvider>{children}</ThemePreferenceProvider>;

function useBoth() {
  return { scheme: useColorScheme(), ...useThemePreference() };
}

describe('Appearance preference', () => {
  beforeEach(() => {
    jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue('light');
    jest.spyOn(ReactNative.Appearance, 'setColorScheme').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await AsyncStorage.clear();
  });

  it('follows the system by default, with or without the provider', () => {
    expect(renderHook(() => useColorScheme()).result.current).toBe('light');
    expect(renderHook(() => useBoth(), { wrapper }).result.current.scheme).toBe('light');
  });

  it('overrides the system scheme, saves the choice, and sets the native override', async () => {
    const { result } = renderHook(() => useBoth(), { wrapper });

    act(() => result.current.setPreference('dark'));

    expect(result.current.scheme).toBe('dark');
    expect(ReactNative.Appearance.setColorScheme).toHaveBeenLastCalledWith('dark');
    await waitFor(async () => expect(await AsyncStorage.getItem('@lightbulb_theme_preference')).toBe('dark'));

    act(() => result.current.setPreference('system'));
    expect(result.current.scheme).toBe('light');
    expect(ReactNative.Appearance.setColorScheme).toHaveBeenLastCalledWith(null);
  });

  it('restores a saved choice on launch', async () => {
    await AsyncStorage.setItem('@lightbulb_theme_preference', 'dark');

    const { result } = renderHook(() => useBoth(), { wrapper });

    await waitFor(() => expect(result.current.scheme).toBe('dark'));
  });
});
