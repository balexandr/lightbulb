import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';

import { AccentColor, OnAccent } from '@/constants/theme';
import { FLIP_HINT_MS } from '@/hooks/use-flip-hint';

const CORNER = 84;
// Covers the corner's lower right half, which is the page underneath.
const UNDER = CORNER * Math.SQRT2;
const LIFT_MS = 550;

interface FlipHintProps {
  // The back of the paper, and the page under it.
  paper: string;
  under: string;
  bottomInset: number;
}

// The page's corner lifting, so people find they can swipe it. Touches go
// through it, and screen readers skip it: they have the section tabs.
export function FlipHint({ paper, under, bottomInset }: FlipHintProps) {
  const lift = useRef(new Animated.Value(0)).current;
  const label = useRef(new Animated.Value(0)).current;
  const [still, setStill] = useState(true);

  useEffect(() => {
    let gone = false;
    let animation: Animated.CompositeAnimation | undefined;
    const to = (value: Animated.Value, toValue: number, duration: number) =>
      Animated.timing(value, { toValue, duration, easing: Easing.inOut(Easing.quad), useNativeDriver: Platform.OS !== 'web' });
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then(reduceMotion => {
        if (gone) return;
        if (reduceMotion) return label.setValue(1);
        setStill(false);
        // Up, a flutter, and back down.
        animation = Animated.sequence([
          Animated.parallel([to(lift, 1, LIFT_MS), to(label, 1, LIFT_MS)]),
          to(lift, 0.72, 600),
          to(lift, 1, 600),
          to(lift, 0.8, 600),
          to(lift, 1, 600),
          Animated.delay(Math.max(0, FLIP_HINT_MS - LIFT_MS * 2 - 2400)),
          Animated.parallel([to(lift, 0, LIFT_MS), to(label, 0, LIFT_MS)]),
        ]);
        animation.start();
      });
    return () => {
      gone = true;
      animation?.stop();
    };
  }, [lift, label]);

  return (
    <View style={styles.hint} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {!still && (
        <Animated.View style={[styles.corner, { backgroundColor: paper, transform: [{ scale: lift }] }]}>
          <View style={styles.cut}>
            <View style={[styles.under, { backgroundColor: under }]}>
              {/* Shade beside the fold. */}
              {[14, 9, 4].map(borderWidth => <View key={borderWidth} style={[styles.shade, { borderWidth }]} />)}
            </View>
          </View>
        </Animated.View>
      )}
      <Animated.View style={[styles.label, { bottom: Math.max(bottomInset, 12) + 8, opacity: label }]}>
        <MaterialIcons name="swipe" size={18} color={OnAccent} />
        <Text style={styles.labelText}>Swipe to Flip</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  hint: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden',
  },
  corner: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: CORNER,
    height: CORNER,
    borderTopLeftRadius: 4,
    transformOrigin: 'bottom right',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 6,
    shadowOffset: { width: -2, height: -2 },
  },
  cut: {
    flex: 1,
    overflow: 'hidden',
    borderTopLeftRadius: 4,
  },
  under: {
    position: 'absolute',
    left: CORNER - UNDER / 2,
    top: CORNER - UNDER / 2,
    width: UNDER,
    height: UNDER,
    transform: [{ rotate: '45deg' }],
  },
  shade: {
    ...StyleSheet.absoluteFillObject,
    borderColor: 'rgba(0, 0, 0, 0.08)',
  },
  label: {
    position: 'absolute',
    right: CORNER + 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: AccentColor,
  },
  labelText: {
    color: OnAccent,
    fontSize: 15,
    fontWeight: '600',
  },
});
