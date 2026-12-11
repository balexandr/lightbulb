import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { ComponentProps } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Sport, SPORT_LABELS, Team } from '@/constants/sports';
import { teamColors } from '@/constants/teamColors';
import { HeadlineFont } from '@/constants/theme';

const ICONS: Record<Sport, ComponentProps<typeof MaterialIcons>['name']> = {
  football: 'sports-football',
  basketball: 'sports-basketball',
  baseball: 'sports-baseball',
  hockey: 'sports-hockey',
  soccer: 'sports-soccer',
};

// Opens a team's part of the sports page: a bar in its colors.
export function TeamHeader({ team }: { team: Team }) {
  const { main, accent, text } = teamColors(team);
  return (
    <View style={[styles.bar, { backgroundColor: main, borderBottomColor: accent }]} accessible accessibilityRole="header" accessibilityLabel={`${team.name}, ${SPORT_LABELS[team.sport]}`}>
      <MaterialIcons name={ICONS[team.sport]} size={26} color={text} />
      <Text style={[styles.name, { color: text }]} numberOfLines={1}>{team.name}</Text>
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
});
