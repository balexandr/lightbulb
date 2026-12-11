import { createContext, ReactNode, useContext, useRef } from 'react';
import { AccessibilityActionEvent, StyleSheet, Text, TouchableOpacity } from 'react-native';
import type { GestureType } from 'react-native-gesture-handler';
import ReanimatedSwipeable, { SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

// The page's own swipe, which turns it. A row being swiped holds it off.
export const PageSwipe = createContext<GestureType | null>(null);

// Apple's own red, as in Mail and Messages, a touch brighter in the dark.
const REMOVE_RED = { light: '#FF3B30', dark: '#FF453A' };
const ACTION_WIDTH = 92;
// Ahead of the page turn's 14, so a swipe on a row is the row's.
const TAKES_HOLD = 10;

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

// Slide a row left to show Remove; it takes a tap on Remove, so a stray
// touch can't take a row away.
export function SwipeToRemove({ children, label, onRemove }: SwipeToRemoveProps) {
  const page = useContext(PageSwipe);
  const scheme = useColorScheme() ?? 'light';
  const colors = Colors[scheme];
  const row = useRef<SwipeableMethods>(null);

  return (
    <ReanimatedSwipeable
      ref={row}
      friction={1.5}
      rightThreshold={ACTION_WIDTH / 2}
      overshootRight={false}
      dragOffsetFromRightEdge={TAKES_HOLD}
      // Only leftward: rightward is the page's.
      dragOffsetFromLeftEdge={10000}
      blocksExternalGesture={page ?? undefined}
      onSwipeableOpenStartDrag={noteSwipe}
      onSwipeableCloseStartDrag={noteSwipe}
      onSwipeableWillOpen={() => {
        noteSwipe();
        if (openRow && openRow !== row.current) openRow.close();
        openRow = row.current;
      }}
      onSwipeableClose={() => {
        if (openRow === row.current) openRow = null;
      }}
      childrenContainerStyle={{ backgroundColor: colors.background }}
      renderRightActions={() => (
        <TouchableOpacity
          style={[styles.action, { backgroundColor: REMOVE_RED[scheme] }]}
          onPress={() => {
            row.current?.close();
            onRemove();
          }}
          accessibilityRole="button"
          accessibilityLabel={`Remove: ${label}`}
        >
          <Text style={styles.actionText}>Remove</Text>
        </TouchableOpacity>
      )}
    >
      {children}
    </ReanimatedSwipeable>
  );
}

const styles = StyleSheet.create({
  action: {
    width: ACTION_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: {
    color: '#fff',
    fontSize: 17,
  },
});
