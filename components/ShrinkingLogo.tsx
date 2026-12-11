import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View } from 'react-native';

import { AccentColor, Colors, HeadlineFont, OnAccent } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Bulb } from './Bulb';

const FULL_HEIGHT = 62;
const COMPACT_HEIGHT = 44;
const DURATION_MS = 220;

interface ShrinkingLogoProps {
  // True once the reader has scrolled into the news.
  compact: boolean;
  // The section's name.
  title?: string;
  onPressBulb: () => void;
}

// The name at the top of the page, which turns into the bulb on scroll.
// The bulb goes back to the top.
export function ShrinkingLogo({ compact, title = 'Lightbulb', onPressBulb }: ShrinkingLogoProps) {
  const colors = Colors[useColorScheme() ?? 'light'];
  const progress = useRef(new Animated.Value(compact ? 1 : 0)).current;
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => listener?.remove();
  }, []);

  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: compact ? 1 : 0,
      duration: reduceMotion ? 0 : DURATION_MS,
      easing: Easing.out(Easing.cubic),
      // Height can't use it.
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [compact, progress, reduceMotion]);

  const between = (from: number, to: number) => progress.interpolate({ inputRange: [0, 1], outputRange: [from, to] });

  return (
    <Pressable
      onPress={onPressBulb}
      disabled={!compact}
      accessibilityRole={compact ? 'button' : 'header'}
      accessibilityLabel={compact ? 'Back to top' : title}
      style={styles.press}
    >
      <Animated.View style={[styles.slot, { height: between(FULL_HEIGHT, COMPACT_HEIGHT) }]}>
        <Animated.Text
          style={[
            styles.name,
            { color: colors.text, opacity: progress.interpolate({ inputRange: [0, 0.7], outputRange: [1, 0], extrapolate: 'clamp' }), transform: [{ scale: between(1, 0.3) }] },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {title}
        </Animated.Text>
        <Animated.View
          style={[
            styles.bulb,
            { opacity: progress.interpolate({ inputRange: [0.3, 1], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ scale: between(0.5, 1) }] },
          ]}
        >
          <View style={styles.badge}>
            <Bulb size={25} color={OnAccent} />
          </View>
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  press: {
    flex: 1,
  },
  slot: {
    justifyContent: 'center',
  },
  name: {
    fontFamily: HeadlineFont,
    fontSize: 40,
    // Room for the tail of the g.
    lineHeight: 56,
    letterSpacing: -1.6,
    transformOrigin: 'left center',
  },
  bulb: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    transformOrigin: 'left center',
  },
  badge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: AccentColor,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
