import { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Headline } from '@/utils/teamScore';

const TURN_MS = 5000;

// The score beside the section names. Several games take turns.
export function LiveScore({ games, onPress }: { games: Headline[]; onPress: (team: string) => void }) {
  const [turn, setTurn] = useState(0);
  const several = games.length > 1;

  useEffect(() => {
    if (!several) return;
    const timer = setInterval(() => setTurn(t => t + 1), TURN_MS);
    return () => clearInterval(timer);
  }, [several]);

  const game = games[turn % games.length];
  if (!game) return null;
  return (
    <TouchableOpacity
      style={styles.row}
      onPress={() => onPress(game.team)}
      accessibilityRole="button"
      accessibilityLabel={`Live score: ${game.text}${game.when ? `, ${game.when}` : ''}`}
      accessibilityHint={`Opens ${game.team} in Sports`}
    >
      <View style={styles.dot} />
      <ThemedText style={styles.text} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
        <Text style={styles.score}>{game.text}</Text>
        {game.when ? <Text style={styles.when}> {game.when}</Text> : null}
      </ThemedText>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
    height: 34,
    flexShrink: 0,
    maxWidth: '49%',
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#E5252A',
  },
  text: {
    flexShrink: 1,
    fontSize: 13,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
  score: {
    fontWeight: '700',
  },
  when: {
    opacity: 0.65,
  },
});
