import { useEffect, useRef, useState } from 'react';
import { useSharedValue } from 'react-native-reanimated';
import { AccessibilityInfo, Platform, View } from 'react-native';
import * as Haptics from 'expo-haptics';

import { FlipDirection, Hand } from '@/components/PageFlip';
import { SectionId } from '@/constants/sections';
import { logger } from '@/utils/logger';
import { dropPage, loadPage, PageSource, takePagePicture } from '@/utils/pagePicture';

// What turns when there's no picture of the page itself.
const STAND_IN_PAGE = {
  light: require('@/assets/images/newsprint/page1-light.png'),
  dark: require('@/assets/images/newsprint/page1-dark.png'),
};
// A page turns this soon after the tap: a slower picture gives way to the stand-in.
const CAPTURE_TIMEOUT_MS = 400;

export interface Flip {
  pictures: PageSource[];
  direction: FlipDirection;
  from: SectionId;
  to: SectionId;
  hand?: Hand;
}

// Turns the paper's pages: it turns a picture of the page, over the real
// one. `order` is the sections in page order.
export function usePageFlip(order: SectionId[], colorScheme: 'light' | 'dark') {
  const pageRef = useRef<View>(null);
  const [section, setSection] = useState<SectionId>('front');
  const [flip, setFlip] = useState<Flip | null>(null);
  const busy = useRef(false);
  // The one thumb that turns pages, read where the screen is drawn.
  const pulled = useSharedValue(0);
  const outcome = useSharedValue<Hand['outcome']['value']>(null);
  const thumb = useRef<Hand>({ pulled, outcome }).current;
  // Which ways a thumb can turn the page now: 1 back, 2 forward. Kept
  // where the screen is drawn, so a swipe that can't turn doesn't take the touch.
  const turnable = useSharedValue(0);
  // The page as it was when last left, to turn back to.
  const pictures = useRef<Partial<Record<SectionId, PageSource>>>({});
  const reduceMotion = useRef(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(on => { reduceMotion.current = on; }).catch(() => {});
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', on => { reduceMotion.current = on; });
    return () => listener?.remove();
  }, []);

  // Ready before the first turn, in case the picture is slow.
  useEffect(() => {
    loadPage(STAND_IN_PAGE[colorScheme]).catch(() => {});
  }, [colorScheme]);

  // A light page mustn't turn up in dark mode.
  useEffect(() => {
    Object.values(pictures.current).forEach(dropPage);
    pictures.current = {};
  }, [colorScheme]);
  useEffect(() => () => Object.values(pictures.current).forEach(dropPage), []);

  // A section can go away: another city, or no sports picked.
  const current = order.includes(section) ? section : order[0];
  const syncTurnable = () => {
    const at = order.indexOf(current);
    turnable.value = busy.current ? 0 : (at > 0 ? 1 : 0) | (at < order.length - 1 ? 2 : 0);
  };
  useEffect(syncTurnable);
  const setBusy = (on: boolean) => {
    busy.current = on;
    syncTurnable();
  };

  const turn = async (to: SectionId, hand?: Hand) => {
    if (busy.current || to === current || !order.includes(to)) return;
    setBusy(true);
    if (Platform.OS === 'ios') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const direction: FlipDirection = order.indexOf(to) > order.indexOf(current) ? 'forward' : 'back';
    if (reduceMotion.current) {
      // Nothing moves, so wait to see which way the thumb goes.
      while (hand && !hand.outcome.value) await new Promise(resolve => setTimeout(resolve, 50));
      if (hand?.outcome.value === 'dropped') {
        setBusy(false);
        return;
      }
      setSection(to);
      setBusy(false);
      return;
    }
    // A thumb can't wait for a picture it doesn't need.
    if (direction === 'forward' || !hand) {
      dropPage(pictures.current[current]);
      delete pictures.current[current];
      const taking = takePagePicture(pageRef);
      try {
        pictures.current[current] = await Promise.race([
          taking,
          new Promise<never>((_resolve, reject) => setTimeout(() => reject(new Error('too slow')), CAPTURE_TIMEOUT_MS)),
        ]);
      } catch (error) {
        // A stand-in page turns instead, and a late picture is let go.
        taking.then(dropPage, () => {});
        logger.info('Could not picture the page:', error);
      }
    }
    // Let go of before the page even lifted.
    if (hand?.outcome.value === 'dropped') {
      setBusy(false);
      return;
    }
    const top = pictures.current[direction === 'forward' ? current : to] ?? (await loadPage(STAND_IN_PAGE[colorScheme]));
    setFlip({ pictures: [top], direction, from: current, to, hand });
  };

  const goTo = (to: SectionId) => turn(to);

  // A thumb has taken hold of the page: it turns as `thumb` moves. `step`
  // is 1 for the next page, -1 for the one before.
  const grab = (step: 1 | -1) => {
    const to = pageFrom(step);
    if (to) turn(to, thumb);
  };
  const pageFrom = (step: 1 | -1): SectionId | undefined => (busy.current ? undefined : order[order.indexOf(current) + step]);

  // Forward, the next page is put under the turning one as it lifts. Back,
  // it's put there once the turning one covers everything.
  const onFlipStart = () => {
    if (flip?.direction === 'forward') setSection(flip.to);
  };
  const onFlipEnd = (turned: boolean) => {
    if (flip && turned !== (flip.direction === 'forward')) setSection(turned ? flip.to : flip.from);
    // One frame later, so the real page is up before its picture goes.
    requestAnimationFrame(() => {
      setFlip(null);
      setBusy(false);
    });
  };

  return { pageRef, section: current, flip, goTo, grab, thumb, turnable, onFlipStart, onFlipEnd };
}
