import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, ImageSourcePropType, Platform, StyleSheet, View } from 'react-native';

import { PagePicture } from './PagePicture';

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
const STEPS = 48;
const PERSPECTIVE = 1500;
// In case a picture of the page never loads.
const LOAD_TIMEOUT_MS = 500;

export type FlipDirection = 'forward' | 'back';

// A thumb turning the page. It changes as the thumb moves.
export interface Hand {
  // How far the page's outer edge has been pulled, as a share of the page.
  pulled: number;
  // Set once it lets go: did it turn the page, or drop it back?
  outcome: 'turned' | 'dropped' | null;
}

// How far strip `strip` of one sheet has turned, in degrees, `progress`
// of the way through: 0 is flat, 90 is edge-on.
export function stripAngle(strip: number, progress: number): number {
  const start = (1 - strip / (STRIPS - 1)) * LAG;
  const t = Math.min(1, Math.max(0, (progress * TURNED - start) / (1 - LAG)));
  return 180 * t * t * (3 - 2 * t);
}

// How far along sheet `sheet` of `sheets` is, `progress` of the way
// through the whole flip.
export function sheetProgress(sheet: number, sheets: number, progress: number): number {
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

// How far through the turn puts the outer edge there, under the thumb.
export function progressForEdge(edge: number, width: number): number {
  for (let step = 0; step <= 200; step++) {
    if (edgeAt(step / 200, width) <= edge) return step / 200;
  }
  return 1;
}

const SAMPLES = Array.from({ length: STEPS + 1 }, (_, i) => i / STEPS);

interface SheetProps {
  picture: ImageSourcePropType;
  // The whole flip's progress, and where this sheet is in the stack.
  progress: Animated.Value;
  index: number;
  count: number;
  width: number;
  height: number;
  paper: string;
  onLoad?: () => void;
}

function Sheet({ picture, progress, index, count, width, height, paper, onLoad }: SheetProps) {
  const stripWidth = width / STRIPS;
  const { strips, shadow } = useMemo(() => {
    const along = <T extends string | number>(value: (p: number) => T) =>
      progress.interpolate({ inputRange: SAMPLES, outputRange: SAMPLES.map(p => value(sheetProgress(index, count, p))) as any });
    const angle = (strip: number, p: number) => (strip < 0 ? 0 : stripAngle(strip, p));
    // Each strip hangs off the one before it, starting from the spine.
    const hinges = Array.from({ length: STRIPS }, (_, i) => along(p => `${angle(i - 1, p) - angle(i, p)}deg`));
    return {
      strips: hinges.map((_, strip) => ({
        transform: [
          { perspective: PERSPECTIVE },
          ...hinges.slice(0, strip + 1).flatMap((rotateY, i) => (i > 0 ? [{ translateX: stripWidth }, { rotateY }] : [{ rotateY }])),
        ] as any,
        // Darkest edge-on, like paper turning out of the light.
        shade: along(p => 0.3 * Math.sin((angle(strip, p) * Math.PI) / 180)),
        // Past halfway it shows its back: blank, with the print faint through it.
        back: along(p => Math.min(1, Math.max(0, (angle(strip, p) - 85) / 10)) * 0.9),
      })),
      // What this sheet throws on the one beneath.
      shadow: along(p => 0.35 * (1 - p)),
    };
  }, [progress, index, count, stripWidth]);

  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, styles.shadow, { opacity: shadow }]} />
      {strips.map(({ transform, shade, back }, i) => (
        <Animated.View key={i} style={[styles.strip, { width: stripWidth + 1.5, height, transform }]}>
          <PagePicture source={picture} width={width} height={height} offset={i * stripWidth} onLoad={i === STRIPS - 1 ? onLoad : undefined} />
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: paper, opacity: back }]} />
          <Animated.View style={[StyleSheet.absoluteFill, styles.shadow, { opacity: shade }]} />
        </Animated.View>
      ))}
    </>
  );
}

interface PageFlipProps {
  // Pictures of the pages that turn, top one first.
  pictures: ImageSourcePropType[];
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
  const progress = useRef(new Animated.Value(direction === 'forward' ? 0 : 1, { useNativeDriver: Platform.OS !== 'web' })).current;
  const [loaded, setLoaded] = useState(false);
  const waitingFor = useRef(pictures.length);

  useEffect(() => {
    const timer = setTimeout(() => setLoaded(true), LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, []);

  const latest = useRef({ onStart, onEnd });
  latest.current = { onStart, onEnd };
  useEffect(() => {
    if (!loaded) return;
    latest.current.onStart();
    let at = direction === 'forward' ? 0 : 1;
    let frame: number | undefined;
    let animation: Animated.CompositeAnimation | undefined;
    const finish = (turned: boolean) => {
      const end = (direction === 'forward') === turned ? 1 : 0;
      animation = Animated.timing(progress, {
        toValue: end,
        duration: hand ? Math.max(MIN_LET_GO_MS, LET_GO_MS * Math.abs(end - at)) : DURATION_MS,
        // Let go of, it's already moving.
        easing: hand ? Easing.out(Easing.quad) : Easing.inOut(Easing.quad),
        useNativeDriver: true,
      });
      animation.start(({ finished }) => finished && latest.current.onEnd(turned));
    };
    const follow = () => {
      if (!hand || hand.outcome) return finish(hand?.outcome !== 'dropped');
      const goal = progressForEdge(direction === 'forward' ? 1 - hand.pulled : hand.pulled, width);
      // Most of the way each frame, so it catches up smoothly.
      at += (goal - at) * 0.4;
      progress.setValue(at);
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      animation?.stop();
    };
  }, [loaded, direction, hand, progress, width]);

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
