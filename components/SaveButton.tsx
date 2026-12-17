import { MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet } from 'react-native';

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { saved, SavedItem } from '@/services/saved';
import { logger } from '@/utils/logger';

interface SaveButtonProps {
  item: Omit<SavedItem, 'savedAt'>;
  isSaved: boolean;
}

// The bookmark beside a story or place: saved for later, on this phone.
export function SaveButton({ item, isSaved }: SaveButtonProps) {
  const colors = Colors[useColorScheme() ?? 'light'];
  return (
    <Pressable
      testID="save-button"
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        saved.toggle(item).catch(error => logger.error('Cannot save:', error));
      }}
      hitSlop={10}
      style={styles.button}
      accessibilityRole="button"
      accessibilityLabel={isSaved ? `Saved. Remove ${item.title} from Saved` : `Save ${item.title}`}
      accessibilityState={{ selected: isSaved }}
    >
      <MaterialIcons name={isSaved ? 'bookmark' : 'bookmark-border'} size={22} color={colors.icon} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    padding: 4,
  },
});
