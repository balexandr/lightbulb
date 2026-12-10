import { ComponentProps } from 'react';
import { StyleProp, StyleSheet, Text, TextStyle } from 'react-native';

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { TitleDiffToken } from '@/utils/storyClustering';
import { ThemedText } from './themed-text';

interface WordDiffProps {
  tokens: TitleDiffToken[];
  type?: ComponentProps<typeof ThemedText>['type'];
  style?: StyleProp<TextStyle>;
  // For text that's already bold, where the highlight alone marks words.
  alreadyBold?: boolean;
}

// Renders a diffTitleWords/diffWords token array as text, word-shared
// plain and word-unique highlighted - the one place this app decides what
// "word differs" looks like, reused by CoverageComparisonModal.tsx's
// cross-outlet headline diff (§16.3 #1) and IlluminateModal's
// "compare to the generic version" diff (§19.1), which were previously two
// copies of the same nested-Text/style pair. One neutral highlight style
// only (the shared yellow highlight, bold+background together, never
// color-by-source/lean) - see utils/storyClustering.ts's TitleDiffToken
// for the full rationale this enforces.
export function WordDiff({ tokens, type, style, alreadyBold }: WordDiffProps) {
  const colors = Colors[useColorScheme() ?? 'light'];
  return (
    <ThemedText type={type} style={style}>
      {tokens.map((token, i) => (
        <Text key={i} style={token.shared ? undefined : [{ backgroundColor: colors.highlight }, !alreadyBold && styles.diffWord]}>
          {token.text}
        </Text>
      ))}
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  diffWord: {
    fontWeight: '800',
  },
});
