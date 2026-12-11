import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { StyleSheet, Text, View } from 'react-native';

import { AccentColor, HeadlineFont, OnAccent } from '@/constants/theme';
import { Game } from '@/types/scores';

// The football game everyone's watching, at the top of the sports page.
export function NationalGame({ game }: { game: Game }) {
  return (
    <View style={styles.bar} accessible accessibilityLabel={`${game.national}: ${game.awayShort} ${game.awayScore}, ${game.homeShort} ${game.homeScore}, ${game.detail}`}>
      <MaterialIcons name="sports-football" size={26} color="#fff" />
      <View style={styles.words}>
        <Text style={styles.label} numberOfLines={1}>{game.national} · {game.detail}</Text>
        <Text style={styles.score} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
          {game.awayShort} {game.awayScore} – {game.homeScore} {game.homeShort}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 16,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: OnAccent,
    borderBottomWidth: 4,
    borderBottomColor: AccentColor,
  },
  words: {
    flex: 1,
  },
  label: {
    color: '#fff',
    fontSize: 13,
    lineHeight: 17,
  },
  score: {
    color: '#fff',
    fontFamily: HeadlineFont,
    fontSize: 21,
    lineHeight: 28,
    letterSpacing: -0.4,
    fontVariant: ['tabular-nums', 'lining-nums'],
  },
});
