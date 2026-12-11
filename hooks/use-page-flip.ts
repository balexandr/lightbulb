import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ImageSourcePropType, Platform, View } from 'react-native';
import * as Haptics from 'expo-haptics';

import { FlipDirection, Hand } from '@/components/PageFlip';
import { SectionId } from '@/constants/sections';
import { logger } from '@/utils/logger';
import { takePagePicture } from '@/utils/pagePicture';

// What turns when there's no picture of the page itself.
const STAND_IN_PAGE = {
  light: require('@/assets/images/newsprint/page1-light.png'),
  dark: require('@/assets/images/newsprint/page1-dark.png'),
};
const CAPTURE_TIMEOUT_MS = 1500;

export interface Flip {
  pictures: ImageSourcePropType[];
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
  // The page as it was when last left, to turn back to.
  const pictures = useRef<Partial<Record<SectionId, string>>>({});
  const reduceMotion = useRef(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(on => { reduceMotion.current = on; }).catch(() => {});
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', on => { reduceMotion.current = on; });
    return () => listener?.remove();
  }, []);

  // A light page mustn't turn up in dark mode.
  useEffect(() => {
    pictures.current = {};
  }, [colorScheme]);

  // A section can go away: another city, or no sports picked.
  const current = order.includes(section) ? section : order[0];

  const turn = async (to: SectionId, hand?: Hand) => {
    if (busy.current || to === current || !order.includes(to)) return;
    busy.current = true;
    if (Platform.OS === 'ios') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const direction: FlipDirection = order.indexOf(to) > order.indexOf(current) ? 'forward' : 'back';
    if (reduceMotion.current) {
      // Nothing moves, so wait to see which way the thumb goes.
      while (hand && !hand.outcome) await new Promise(resolve => setTimeout(resolve, 50));
      if (hand?.outcome === 'dropped') {
        busy.current = false;
        return;
      }
      setSection(to);
      busy.current = false;
      return;
    }
    // A thumb can't wait for a picture it doesn't need.
    if (direction === 'forward' || !hand) {
      try {
        pictures.current[current] = await Promise.race([
          takePagePicture(pageRef),
          new Promise<never>((_resolve, reject) => setTimeout(() => reject(new Error('too slow')), CAPTURE_TIMEOUT_MS)),
        ]);
      } catch (error) {
        // A stand-in page turns instead.
        delete pictures.current[current];
        logger.info('Could not picture the page:', error);
      }
    }
    // Let go of before the page even lifted.
    if (hand?.outcome === 'dropped') {
      busy.current = false;
      return;
    }
    const top = pictures.current[direction === 'forward' ? current : to];
    setFlip({ pictures: [top ? { uri: top } : STAND_IN_PAGE[colorScheme]], direction, from: current, to, hand });
  };

  const goTo = (to: SectionId) => turn(to);

  // A thumb has hold of the page: move the hand it returns. Null if there's
  // no page that way. `step` is 1 for the next page, -1 for the one before.
  const grab = (step: 1 | -1): Hand | null => {
    const to = pageFrom(step);
    if (!to) return null;
    const hand: Hand = { pulled: 0, outcome: null };
    turn(to, hand);
    return hand;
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
      busy.current = false;
    });
  };

  return { pageRef, section: current, flip, goTo, grab, pageFrom, onFlipStart, onFlipEnd };
}
