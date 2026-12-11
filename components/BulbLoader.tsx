import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View } from 'react-native';

import { AccentColor, Colors, OnAccent } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Bulb } from './Bulb';

const SIZE = 72;
const CYCLE_MS = 1500;

// Our bulb switching on and off while something loads.
export function BulbLoader() {
  const colors = Colors[useColorScheme() ?? 'light'];
  // 0 is off, 1 is lit, 2 is off again.
  const cycle = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let gone = false;
    let animation: Animated.CompositeAnimation | undefined;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then(still => {
        if (gone) return;
        if (still) return cycle.setValue(1);
        animation = Animated.loop(Animated.timing(cycle, { toValue: 2, duration: CYCLE_MS, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web' }));
        animation.start();
      });
    return () => {
      gone = true;
      animation?.stop();
    };
  }, [cycle]);

  const lit = cycle.interpolate({ inputRange: [0, 0.35, 1.2, 2], outputRange: [0, 1, 1, 0] });

  return (
    <View style={styles.space} accessible accessibilityRole="progressbar" accessibilityLabel="Loading">
      {/* Light spreading out from it. */}
      <Animated.View
        style={[
          styles.disc,
          styles.glow,
          {
            opacity: cycle.interpolate({ inputRange: [0, 0.3, 1.6, 2], outputRange: [0, 0.45, 0, 0] }),
            transform: [{ scale: cycle.interpolate({ inputRange: [0, 0.3, 1.6, 2], outputRange: [1, 1, 1.7, 1.7] }) }],
          },
        ]}
      />
      <View style={[styles.disc, { backgroundColor: colors.border }]} />
      <Animated.View style={[styles.disc, styles.glow, { opacity: lit }]} />
      <Bulb size={46} color={OnAccent} />
    </View>
  );
}

const styles = StyleSheet.create({
  space: {
    width: SIZE * 1.7,
    height: SIZE * 1.7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disc: {
    position: 'absolute',
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
  },
  glow: {
    backgroundColor: AccentColor,
  },
});
