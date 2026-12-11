import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { removeAction, SwipeToRemove, tapped } from '@/components/SwipeToRemove';
import { ThemedText } from '@/components/themed-text';
import { AccentColor, Colors, Divider, HeadlineFont, OnAccent } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { SavedDeadline } from '@/services/deadlineService';
import { formatDeadline, parseDay, reminderTime } from '@/utils/deadlines';

const SHORT_LIST = 3;

interface DeadlinesCardProps {
  deadlines: SavedDeadline[];
  // Reminders need a phone; on web the button isn't shown.
  canRemind: boolean;
  notice: string | null;
  onOpen: (deadline: SavedDeadline) => void;
  onToggleReminder: (deadline: SavedDeadline) => void;
  onDismiss: (deadline: SavedDeadline) => void;
}

// A little tear-off calendar page.
function CalendarPage({ date }: { date: string }) {
  const colors = Colors[useColorScheme() ?? 'light'];
  const day = parseDay(date);
  if (!day) return null;
  return (
    <View style={[styles.page, { borderColor: colors.text }]} accessible={false} importantForAccessibility="no-hide-descendants">
      <View style={styles.pageTop}>
        <Text style={styles.pageMonth}>{day.toLocaleDateString('en-US', { month: 'short' }).toUpperCase()}</Text>
      </View>
      <Text style={[styles.pageDay, { color: colors.text }]}>{day.getDate()}</Text>
    </View>
  );
}

export function DeadlinesCard({ deadlines, canRemind, notice, onOpen, onToggleReminder, onDismiss }: DeadlinesCardProps) {
  const [showAll, setShowAll] = useState(false);
  const colors = Colors[useColorScheme() ?? 'light'];
  if (deadlines.length === 0) return null;
  const shown = showAll ? deadlines : deadlines.slice(0, SHORT_LIST);

  return (
    <View style={styles.card}>
      <View style={[styles.heading, { borderTopColor: colors.text }]}>
        <ThemedText style={styles.title} accessibilityRole="header">Don&apos;t miss</ThemedText>
      </View>

      {shown.map((deadline, i) => (
        <View key={deadline.id} style={i > 0 && styles.divided}>
          <SwipeToRemove label={deadline.action} onRemove={() => onDismiss(deadline)}>
            <View style={styles.row}>
              <TouchableOpacity
                style={styles.main}
                onPress={tapped(() => onOpen(deadline))}
                accessibilityRole="button"
                accessibilityHint="Explains this story"
                {...removeAction(() => onDismiss(deadline))}
              >
                <CalendarPage date={deadline.date} />
                <View style={styles.words}>
                  <ThemedText style={styles.action}>{deadline.action}</ThemedText>
                  <ThemedText style={styles.source} numberOfLines={1}>{formatDeadline(deadline.date)} · {deadline.item.source.name}</ThemedText>
                </View>
              </TouchableOpacity>
              {canRemind && (deadline.reminderId || reminderTime(deadline.date)) && (
                <TouchableOpacity
                  style={styles.icon}
                  onPress={() => onToggleReminder(deadline)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: !!deadline.reminderId }}
                  accessibilityLabel={`${deadline.reminderId ? 'Cancel reminder' : 'Remind me'}: ${deadline.action}`}
                >
                  <MaterialIcons
                    name={deadline.reminderId ? 'notifications-active' : 'notification-add'}
                    size={22}
                    color={deadline.reminderId ? colors.accent : colors.icon}
                  />
                </TouchableOpacity>
              )}
            </View>
          </SwipeToRemove>
        </View>
      ))}

      {notice && <ThemedText style={styles.notice}>{notice}</ThemedText>}

      <ThemedText style={styles.disclaimer}>AI finds these dates in news stories. Confirm before you act.</ThemedText>

      {deadlines.length > SHORT_LIST && (
        <TouchableOpacity style={styles.more} onPress={() => setShowAll(!showAll)} accessibilityRole="button">
          <ThemedText style={styles.moreText}>{showAll ? 'Show less' : `Show all ${deadlines.length}`}</ThemedText>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginTop: 14,
  },
  heading: {
    borderTopWidth: 3,
    paddingTop: 10,
    paddingBottom: 2,
  },
  title: {
    fontFamily: HeadlineFont,
    fontSize: 21,
    lineHeight: 28,
    letterSpacing: -0.5,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
  },
  divided: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Divider,
  },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  words: {
    flex: 1,
  },
  page: {
    width: 50,
    borderWidth: 2,
    borderRadius: 6,
    overflow: 'hidden',
    alignItems: 'center',
  },
  pageTop: {
    alignSelf: 'stretch',
    backgroundColor: AccentColor,
    alignItems: 'center',
  },
  pageMonth: {
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: OnAccent,
  },
  pageDay: {
    fontFamily: HeadlineFont,
    fontSize: 22,
    lineHeight: 31,
  },
  action: {
    fontSize: 16,
    lineHeight: 22,
  },
  source: {
    fontSize: 12,
    lineHeight: 18,
    opacity: 0.65,
  },
  icon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disclaimer: {
    fontSize: 12,
    lineHeight: 18,
    opacity: 0.65,
    paddingTop: 2,
    paddingBottom: 8,
  },
  notice: {
    fontSize: 13,
    lineHeight: 19,
    opacity: 0.8,
    paddingBottom: 8,
  },
  more: {
    paddingVertical: 10,
  },
  moreText: {
    fontSize: 14,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
});
