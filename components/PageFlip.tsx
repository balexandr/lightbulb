import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  runOnJS,
  SharedValue,
  useAnimatedStyle,
  useAnimatedReaction,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import type { PageSource } from '@/utils/pagePicture';
import { PagePicture } from './PagePicture';

// Everything that moves runs where the screen is drawn, not in the app's
// code, so the page keeps up with the thumb however busy the app is.

const DURATION_MS = 1100;
// The rest of the turn, once a thumb lets go.
const LET_GO_MS = 750;
const MIN_LET_GO_MS = 180;
// The page is cut into upright strips that turn one after another, which
// is what makes it bend like paper instead of swinging like a door.
const STRIPS = 16;
// How far behind the outer edge the fold lags, as a share of the turn.
const LAG = 0.4;
// By here the whole page is past the spine and off the screen.
const TURNED = 0.8;
// Each sheet follows the one above by this share of the whole flip.
const STAGGER = 0.2;
const PERSPECTIVE = 1500;
// How finely the thumb's place is matched to the turn.
const EDGE_STEPS = 200;
// When the page first comes up, it eases to the thumb instead of jumping,
// until it's this close.
const CATCH_UP_MS = 90;
const CAUGHT_UP = 0.03;
// In case a picture of the page never loads.
const LOAD_TIMEOUT_MS = 500;

export type FlipDirection = 'forward' | 'back';

// A thumb turning the page, changed as the thumb moves.
export interface Hand {
  // How far the page's outer edge has been pulled, as a share of the page.
  pulled: SharedValue<number>;
  // Set once it lets go: did it turn the page, or drop it back?
  outcome: SharedValue<'turned' | 'dropped' | null>;
}

// How far strip `strip` of one sheet has turned, in degrees, `progress`
// of the way through: 0 is flat, 90 is edge-on.
export function stripAngle(strip: number, progress: number): number {
  'worklet';
  const start = (1 - strip / (STRIPS - 1)) * LAG;
  const t = Math.min(1, Math.max(0, (progress * TURNED - start) / (1 - LAG)));
  return 180 * t * t * (3 - 2 * t);
}

// How far along sheet `sheet` of `sheets` is, `progress` of the way
// through the whole flip.
export function sheetProgress(sheet: number, sheets: number, progress: number): number {
  'worklet';
  const span = 1 - STAGGER * (sheets - 1);
  return Math.min(1, Math.max(0, (progress - STAGGER * sheet) / span));
}

// Where the page's outer edge is on screen, `progress` of the way through:
// 1 is flat at the right side, 0 is at the spine.
export function edgeAt(progress: number, width: number): number {
  let x = 0;
  let z = 0;
  for (let i = 0; i < STRIPS; i++) {
    const turned = (stripAngle(i, progress) * Math.PI) / 180;
    x += Math.cos(turned) / STRIPS;
    z += (Math.sin(turned) * width) / STRIPS;
  }
  return (x * PERSPECTIVE) / (PERSPECTIVE - z);
}

// Where the edge is at each step of the turn, worked out once per width.
export function edgeTable(width: number): number[] {
  return Array.from({ length: EDGE_STEPS + 1 }, (_, step) => edgeAt(step / EDGE_STEPS, width));
}

// How far through the turn puts the outer edge there, under the thumb.
export function progressAt(edge: number, table: number[]): number {
  'worklet';
  for (let step = 0; step < table.length; step++) {
    if (table[step] <= edge) return step / (table.length - 1);
  }
  return 1;
}

export function progressForEdge(edge: number, width: number): number {
  return progressAt(edge, edgeTable(width));
}

interface StripProps {
  strip: number;
  picture: PageSource;
  progress: SharedValue<number>;
  sheet: number;
  sheets: number;
  width: number;
  height: number;
  paper: string;
  onLoad?: () => void;
}

function Strip({ strip, picture, progress, sheet, sheets, width, height, paper, onLoad }: StripProps) {
  const stripWidth = width / STRIPS;
  const turn = useAnimatedStyle(() => {
    const p = sheetProgress(sheet, sheets, progress.value);
    // Each strip hangs off the one before it, starting from the spine.
    const transform: ({ perspective: number } | { rotateY: string } | { translateX: number })[] = [{ perspective: PERSPECTIVE }];
    let before = 0;
    for (let i = 0; i <= strip; i++) {
      const angle = stripAngle(i, p);
      if (i > 0) transform.push({ translateX: stripWidth });
      transform.push({ rotateY: `${before - angle}deg` });
      before = angle;
    }
    return { transform };
  });
  // Past halfway it shows its back: blank, with the print faint through it.
  const back = useAnimatedStyle(() => {
    const angle = stripAngle(strip, sheetProgress(sheet, sheets, progress.value));
    return { opacity: Math.min(1, Math.max(0, (angle - 85) / 10)) * 0.9 };
  });
  // Darkest edge-on, like paper turning out of the light.
  const shade = useAnimatedStyle(() => {
    const angle = stripAngle(strip, sheetProgress(sheet, sheets, progress.value));
    return { opacity: 0.3 * Math.sin((angle * Math.PI) / 180) };
  });

  return (
    <Animated.View style={[styles.strip, { width: stripWidth + 1.5, height }, turn]}>
      <PagePicture source={picture} width={width} height={height} offset={strip * stripWidth} onLoad={onLoad} />
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: paper }, back]} />
      <Animated.View style={[StyleSheet.absoluteFill, styles.shadow, shade]} />
    </Animated.View>
  );
}

interface SheetProps {
  picture: PageSource;
  // The whole flip's progress, and where this sheet is in the stack.
  progress: SharedValue<number>;
  index: number;
  count: number;
  width: number;
  height: number;
  paper: string;
  onLoad?: () => void;
}

function Sheet({ picture, progress, index, count, width, height, paper, onLoad }: SheetProps) {
  // What this sheet throws on the one beneath.
  const shadow = useAnimatedStyle(() => ({ opacity: 0.35 * (1 - sheetProgress(index, count, progress.value)) }));
  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, styles.shadow, shadow]} />
      {Array.from({ length: STRIPS }, (_, i) => (
        <Strip
          key={i}
          strip={i}
          picture={picture}
          progress={progress}
          sheet={index}
          sheets={count}
          width={width}
          height={height}
          paper={paper}
          onLoad={i === STRIPS - 1 ? onLoad : undefined}
        />
      ))}
    </>
  );
}

interface PageFlipProps {
  // Pictures of the pages that turn, top one first.
  pictures: PageSource[];
  // Forward turns them away; back brings them back.
  direction: FlipDirection;
  // Given when a thumb is doing the turning.
  hand?: Hand;
  width: number;
  height: number;
  // The color of the back of the paper.
  paper: string;
  // The pictures are up, so the page under them can change.
  onStart: () => void;
  // False if the page was let go of and fell back.
  onEnd: (turned: boolean) => void;
}

// Flips through the paper.
export function PageFlip({ pictures, direction, hand, width, height, paper, onStart, onEnd }: PageFlipProps) {
  const forward = direction === 'forward';
  const progress = useSharedValue(forward ? 0 : 1);
  const [loaded, setLoaded] = useState(false);
  const waitingFor = useRef(pictures.length);
  const table = useMemo(() => edgeTable(width), [width]);

  useEffect(() => {
    const timer = setTimeout(() => setLoaded(true), LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, []);

  const latest = useRef({ onStart, onEnd });
  latest.current = { onStart, onEnd };
  const ended = useRef((turned: boolean) => latest.current.onEnd(turned)).current;

  // Goes the rest of the way: over, or back where it was.
  const finish = (turned: boolean, letGo: boolean) => {
    'worklet';
    const end = forward === turned ? 1 : 0;
    progress.value = withTiming(
      end,
      {
        duration: letGo ? Math.max(MIN_LET_GO_MS, LET_GO_MS * Math.abs(end - progress.value)) : DURATION_MS,
        // Let go of, it's already moving.
        easing: letGo ? Easing.out(Easing.quad) : Easing.inOut(Easing.quad),
      },
      done => {
        if (done) runOnJS(ended)(turned);
      }
    );
  };

  // The page goes where the thumb is, until it lets go. At first it
  // eases over to it, since the thumb may have moved before the page was up.
  const following = useSharedValue(false);
  const caught = useSharedValue(false);
  useAnimatedReaction(
    () => (following.value && hand ? { pulled: hand.pulled.value, outcome: hand.outcome.value } : null),
    now => {
      if (!now) return;
      if (now.outcome) {
        following.value = false;
        finish(now.outcome === 'turned', true);
        return;
      }
      const goal = progressAt(forward ? 1 - now.pulled : now.pulled, table);
      if (caught.value || Math.abs(goal - progress.value) < CAUGHT_UP) {
        caught.value = true;
        progress.value = goal;
      } else {
        progress.value = withTiming(goal, { duration: CATCH_UP_MS, easing: Easing.out(Easing.quad) });
      }
    }
  );

  useEffect(() => {
    if (!loaded) return;
    latest.current.onStart();
    if (hand) following.value = true;
    else finish(true, false);
    return () => {
      following.value = false;
      cancelAnimation(progress);
    };
    // Starts once, when the pictures are up.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  const handleLoad = () => {
    if (--waitingFor.current === 0) setLoaded(true);
  };

  return (
    <View style={[StyleSheet.absoluteFill, styles.page]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {/* Bottom of the stack first. */}
      {pictures
        .map((picture, i) => (
          <Sheet key={i} picture={picture} progress={progress} index={i} count={pictures.length} width={width} height={height} paper={paper} onLoad={handleLoad} />
        ))
        .reverse()}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    overflow: 'hidden',
    zIndex: 2000,
  },
  shadow: {
    backgroundColor: '#000',
  },
  strip: {
    position: 'absolute',
    left: 0,
    top: 0,
    overflow: 'hidden',
    transformOrigin: 'left center',
  },
});
