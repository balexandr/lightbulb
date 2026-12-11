import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { ComponentProps } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Sport, SPORT_LABELS, Team } from '@/constants/sports';
import { teamColors } from '@/constants/teamColors';
import { HeadlineFont } from '@/constants/theme';
import { TeamScore } from '@/utils/teamScore';

const ICONS: Record<Sport, ComponentProps<typeof MaterialIcons>['name']> = {
  football: 'sports-football',
  basketball: 'sports-basketball',
  baseball: 'sports-baseball',
  hockey: 'sports-hockey',
  soccer: 'sports-soccer',
};

// Opens a team's part of the sports page: a bar in its colors, with its
// scores on game day.
export function TeamHeader({ team, scores = [] }: { team: Team; scores?: TeamScore[] }) {
  const { main, accent, text } = teamColors(team);
  const spoken = scores.map(s => `. ${s.ours} to ${s.theirs} ${s.atHome ? 'versus' : 'at'} ${s.opponent}, ${s.detail}`).join('');
  return (
    <View style={[styles.bar, { backgroundColor: main, borderBottomColor: accent }]} accessible accessibilityRole="header" accessibilityLabel={`${team.name}, ${SPORT_LABELS[team.sport]}${spoken}`}>
      <MaterialIcons name={ICONS[team.sport]} size={26} color={text} />
      <Text style={[styles.name, { color: text }]} numberOfLines={1}>{team.name}</Text>
      {scores.length > 0 && (
        <View style={styles.scores}>
          {scores.map((s, i) => (
            <View key={i} style={styles.score}>
              <Text style={[styles.points, { color: text }]} numberOfLines={1}>{s.ours} – {s.theirs}</Text>
              <Text style={[styles.game, { color: text }]} numberOfLines={1}>{s.atHome ? 'vs.' : 'at'} {s.opponent} · {s.detail}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 28,
    marginBottom: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 4,
  },
  name: {
    flexShrink: 1,
    fontFamily: HeadlineFont,
    fontSize: 23,
    lineHeight: 30,
    letterSpacing: -0.5,
  },
  scores: {
    flexShrink: 1,
    marginLeft: 'auto',
    gap: 6,
  },
  score: {
    alignItems: 'flex-end',
  },
  points: {
    fontFamily: HeadlineFont,
    fontSize: 22,
    lineHeight: 28,
    fontVariant: ['tabular-nums', 'lining-nums'],
  },
  game: {
    fontSize: 13,
    lineHeight: 17,
  },
});
