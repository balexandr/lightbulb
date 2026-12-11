import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';

import { logger } from '@/utils/logger';

const STORAGE_KEY = '@lightbulb_flip_hint_shown';
const MAX_TIMES = 2;
const WAIT_MS = 1500;
export const FLIP_HINT_MS = 4000;

// When to show that the pages can be swiped: once the screen has been
// `ready` a moment, on two visits at most, and never after a first flip.
export function useFlipHint(ready: boolean, flipped: boolean) {
  const [visible, setVisible] = useState(false);
  // Times shown, once known. Until then, don't show it.
  const [times, setTimes] = useState(MAX_TIMES);
  const shownThisVisit = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then(stored => setTimes(Number(stored) || 0))
      .catch(error => logger.error('Error loading the flip hint:', error));
  }, []);

  useEffect(() => {
    if (!ready || flipped || times >= MAX_TIMES || shownThisVisit.current) return;
    const timer = setTimeout(() => {
      shownThisVisit.current = true;
      setVisible(true);
      AsyncStorage.setItem(STORAGE_KEY, String(times + 1)).catch(() => {});
    }, WAIT_MS);
    return () => clearTimeout(timer);
  }, [ready, flipped, times]);

  useEffect(() => {
    if (!flipped) return;
    shownThisVisit.current = true;
    AsyncStorage.setItem(STORAGE_KEY, String(MAX_TIMES)).catch(() => {});
  }, [flipped]);

  const hide = useCallback(() => setVisible(false), []);
  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(hide, FLIP_HINT_MS);
    return () => clearTimeout(timer);
  }, [visible, hide]);

  return { visible: visible && ready && !flipped, hide };
}
