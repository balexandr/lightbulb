import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Colors, Divider } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { SavedDeadline } from '@/services/deadlineService';
import { formatDeadline, reminderTime } from '@/utils/deadlines';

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

export function DeadlinesCard({ deadlines, canRemind, notice, onOpen, onToggleReminder, onDismiss }: DeadlinesCardProps) {
  const [showAll, setShowAll] = useState(false);
  const colors = Colors[useColorScheme() ?? 'light'];
  if (deadlines.length === 0) return null;
  const shown = showAll ? deadlines : deadlines.slice(0, SHORT_LIST);

  return (
    <View style={[styles.card, { borderColor: colors.border }]}>
      <View style={styles.heading}>
        <MaterialIcons name="event" size={18} color={colors.accent} />
        <ThemedText style={styles.title} accessibilityRole="header">Don&apos;t miss</ThemedText>
      </View>

      {shown.map((deadline, i) => (
        <View key={deadline.id} style={[styles.row, i > 0 && styles.divided]}>
          <TouchableOpacity
            style={styles.main}
            onPress={() => onOpen(deadline)}
            accessibilityRole="button"
            accessibilityHint="Explains this story"
          >
            <ThemedText style={styles.date}>{formatDeadline(deadline.date)}</ThemedText>
            <ThemedText style={styles.action}>{deadline.action}</ThemedText>
            <ThemedText style={styles.source} numberOfLines={1}>{deadline.item.source.name}</ThemedText>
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
          <TouchableOpacity
            style={styles.icon}
            onPress={() => onDismiss(deadline)}
            accessibilityRole="button"
            accessibilityLabel={`Hide: ${deadline.action}`}
          >
            <MaterialIcons name="close" size={20} color={colors.icon} />
          </TouchableOpacity>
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
    marginTop: 12,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
    borderRadius: 12,
    borderWidth: 1,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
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
  },
  date: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '700',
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
