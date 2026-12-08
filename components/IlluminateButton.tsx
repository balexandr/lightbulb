import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import * as Haptics from 'expo-haptics';
import { useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text } from 'react-native';

import { AccentColor } from '@/constants/theme';

interface IlluminateButtonProps {
  onPress: () => void;
}

// Two independent feedback channels, not one: onHoverIn/onHoverOut (the
// "lights up" + scale-up flourish) only fire for web/mouse users and are
// inert on iOS/Android, so onPressIn/onPressOut + a light haptic cover the
// touch case specifically - without them, tapping this button (the app's
// primary action) gave zero visual or tactile response on a real device.
// No emoji swapping on press - keep the icon fixed, that kind of cutesy
// micro-animation reads as generic AI-generated UI.
export function IlluminateButton({ onPress }: IlluminateButtonProps) {
  const [isHovered, setIsHovered] = useState(false);
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = (toValue: number) => {
    Animated.spring(scale, { toValue, useNativeDriver: true, friction: 5, tension: 140 }).start();
  };

  return (
    <Pressable
      testID="illuminate-button"
      onPress={onPress}
      onHoverIn={() => {
        setIsHovered(true);
        animateTo(1.08);
      }}
      onHoverOut={() => {
        setIsHovered(false);
        animateTo(1);
      }}
      onPressIn={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        animateTo(0.92);
      }}
      onPressOut={() => animateTo(isHovered ? 1.08 : 1)}
      style={[styles.button, isHovered && styles.buttonHovered]}
    >
      <Animated.View style={[styles.row, { transform: [{ scale }] }]}>
        <MaterialIcons name="lightbulb" size={14} color={AccentColor} />
        <Text style={styles.text}>Illuminate</Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: `${AccentColor}26`,
    marginLeft: 8,
  },
  buttonHovered: {
    backgroundColor: `${AccentColor}59`,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  text: {
    fontSize: 12,
    fontWeight: '600',
    color: AccentColor,
  },
});
