import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Appearance, Platform } from 'react-native';

import { ThemePreference, themePreferenceService } from '@/services/themePreferenceService';

interface ThemePreferenceContextValue {
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
}

// Default (no provider, e.g. in tests): follow the system, exactly as the
// app behaved before this setting existed.
const ThemePreferenceContext = createContext<ThemePreferenceContextValue>({
  preference: 'system',
  setPreference: () => undefined,
});

// On iOS/Android the native override also flips system-drawn UI (modal
// sheets, alerts, keyboard) to match. Web has no such API; the
// use-color-scheme hooks handle web through this context alone.
function applyNativeOverride(preference: ThemePreference) {
  if (Platform.OS === 'web') return;
  Appearance.setColorScheme(preference === 'system' ? null : preference);
}

export function ThemePreferenceProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>('system');

  useEffect(() => {
    let active = true;
    themePreferenceService.get().then(stored => {
      if (!active) return;
      setPreferenceState(stored);
      applyNativeOverride(stored);
    });
    return () => {
      active = false;
    };
  }, []);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    applyNativeOverride(next);
    themePreferenceService.set(next);
  }, []);

  const value = useMemo(() => ({ preference, setPreference }), [preference, setPreference]);
  return <ThemePreferenceContext.Provider value={value}>{children}</ThemePreferenceContext.Provider>;
}

export function useThemePreference(): ThemePreferenceContextValue {
  return useContext(ThemePreferenceContext);
}
