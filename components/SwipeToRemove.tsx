import * as Haptics from 'expo-haptics';
import { createContext, ReactNode, useContext, useRef } from 'react';
import { AccessibilityActionEvent, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { GestureType } from 'react-native-gesture-handler';
import ReanimatedSwipeable, { SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { runOnJS, SharedValue, useAnimatedReaction, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

// The page's own swipe, which turns it. A row being swiped holds it off.
export const PageSwipe = createContext<GestureType | null>(null);

// Apple's own red, as in Mail and Messages, a touch brighter in the dark.
const REMOVE_RED = { light: '#FF3B30', dark: '#FF453A' };
const ACTION_WIDTH = 92;
// Ahead of the page turn's 14, so a swipe on a row is the row's.
const TAKES_HOLD = 10;
// Slid this far across, as in Mail, a row goes on letting go: no tap needed.
export const FULL_SWIPE = 0.45;

// For the row's button: VoiceOver can't slide, so it offers Remove instead.
export function removeAction(onRemove: () => void) {
  return {
    accessibilityActions: [{ name: 'remove', label: 'Remove' }],
    onAccessibilityAction: ({ nativeEvent }: AccessibilityActionEvent) => {
      if (nativeEvent.actionName === 'remove') onRemove();
    },
  };
}

// One row open at a time: opening another closes it.
let openRow: SwipeableMethods | null = null;

// A finger that slid, a row or the page, isn't a tap on what it slid
// over. Taps this soon after are let go.
const AFTER_SWIPE_MS = 400;
let swipedAt = 0;
export function noteSwipe() {
  swipedAt = Date.now();
}

// A tap on a story: let go if it came from a slide, and if a row is open,
// it just closes it, as in other apps.
export function tapped<A extends unknown[]>(open: (...args: A) => void) {
  return (...args: A) => {
    if (openRow) {
      openRow.close();
      return;
    }
    if (Date.now() - swipedAt < AFTER_SWIPE_MS) return;
    open(...args);
  };
}

interface SwipeToRemoveProps {
  children: ReactNode;
  // What's being removed, for VoiceOver.
  label: string;
  onRemove: () => void;
}

interface RemoveButtonProps {
  translation: SharedValue<number>;
  rowWidth: SharedValue<number>;
  color: string;
  label: string;
  onArm: (armed: boolean) => void;
  onPress: () => void;
}

// The red button, which grows with the slide and says when letting go removes.
function RemoveButton({ translation, rowWidth, color, label, onArm, onPress }: RemoveButtonProps) {
  useAnimatedReaction(
    () => rowWidth.value > 0 && -translation.value > rowWidth.value * FULL_SWIPE,
    (armed, before) => {
      if (before !== null && armed !== before) runOnJS(onArm)(armed);
    },
  );
  const grow = useAnimatedStyle(() => ({
    width: Math.max(ACTION_WIDTH, -translation.value),
  }));
  return (
    <Animated.View style={[styles.action, { backgroundColor: color }, grow]}>
      <TouchableOpacity style={styles.press} onPress={onPress} accessibilityRole="button" accessibilityLabel={`Remove: ${label}`}>
        <Text style={styles.actionText}>Remove</Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

// Slide a row left to show Remove and tap it, or slide it most of the way
// across to remove it outright. A short stray slide can't take a row away.
export function SwipeToRemove({ children, label, onRemove }: SwipeToRemoveProps) {
  const page = useContext(PageSwipe);
  const scheme = useColorScheme() ?? 'light';
  const colors = Colors[scheme];
  const row = useRef<SwipeableMethods>(null);
  const rowWidth = useSharedValue(0);
  const armed = useRef(false);
  const arm = (now: boolean) => {
    armed.current = now;
    if (now) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  };

  return (
    <View onLayout={event => (rowWidth.value = event.nativeEvent.layout.width)}>
      <ReanimatedSwipeable
        ref={row}
        friction={1.5}
        rightThreshold={ACTION_WIDTH / 2}
        overshootRight
        dragOffsetFromRightEdge={TAKES_HOLD}
        // Only leftward: rightward is the page's.
        dragOffsetFromLeftEdge={10000}
        blocksExternalGesture={page ?? undefined}
        onSwipeableOpenStartDrag={noteSwipe}
        onSwipeableCloseStartDrag={noteSwipe}
        onSwipeableWillOpen={() => {
          noteSwipe();
          if (armed.current) {
            armed.current = false;
            if (openRow === row.current) openRow = null;
            onRemove();
            return;
          }
          if (openRow && openRow !== row.current) openRow.close();
          openRow = row.current;
        }}
        onSwipeableClose={() => {
          if (openRow === row.current) openRow = null;
        }}
        childrenContainerStyle={{ backgroundColor: colors.background }}
        renderRightActions={(_progress, translation) => (
          <RemoveButton
            translation={translation}
            rowWidth={rowWidth}
            color={REMOVE_RED[scheme]}
            label={label}
            onArm={arm}
            onPress={() => {
              row.current?.close();
              onRemove();
            }}
          />
        )}
      >
        {children}
      </ReanimatedSwipeable>
    </View>
  );
}

const styles = StyleSheet.create({
  action: {
    width: ACTION_WIDTH,
  },
  // "Remove" stays at the button's leading edge as it grows, as in Mail.
  press: {
    flex: 1,
    justifyContent: 'center',
    paddingLeft: 16,
  },
  actionText: {
    color: '#fff',
    fontSize: 17,
  },
});
