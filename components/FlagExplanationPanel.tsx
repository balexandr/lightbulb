import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';

import { Colors, DestructiveColor, OutlineSubtle, PlaceholderText, SurfaceSubtle } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { FlagReason } from '@/services/flagService';
import { ThemedText } from './themed-text';

const FLAG_OPTIONS: { reason: FlagReason; label: string }[] = [
  { reason: 'wrong', label: 'Wrong' },
  { reason: 'off', label: 'Off' },
  { reason: 'too_persuasive', label: 'Too persuasive' },
];

interface FlagExplanationPanelProps {
  // IlluminateModal only renders this component at all when a flag handler
  // is available (§18.5), so it's required here rather than optional.
  onFlag: (flaggedField: FlagReason, freeText?: string) => Promise<void>;
}

// §18.5 "flag this explanation" - reason picker, optional free text,
// submit flow. Split out of IlluminateModal.tsx as its own self-contained
// piece of state (open/reason/text/submitting/submitted) that never reads
// or affects anything else in the modal.
export function FlagExplanationPanel({ onFlag }: FlagExplanationPanelProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const [flagOpen, setFlagOpen] = useState(false);
  const [flagReason, setFlagReason] = useState<FlagReason | null>(null);
  const [flagText, setFlagText] = useState('');
  const [flagSubmitting, setFlagSubmitting] = useState(false);
  const [flagSubmitted, setFlagSubmitted] = useState(false);

  const handleFlagSubmit = async () => {
    if (!flagReason) return;
    setFlagSubmitting(true);
    try {
      await onFlag(flagReason, flagText.trim() || undefined);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setFlagSubmitted(true);
      setFlagOpen(false);
    } catch {
      // Best-effort - a failed flag submission shouldn't block reading.
    } finally {
      setFlagSubmitting(false);
    }
  };

  return (
    <View style={styles.flagSection}>
      {flagSubmitted ? (
        <ThemedText style={styles.flagSubmittedText}>Thanks — this has been flagged.</ThemedText>
      ) : flagOpen ? (
        <View style={styles.flagPanel}>
          <ThemedText style={styles.flagPanelTitle}>What&apos;s wrong with this explanation?</ThemedText>
          <View style={styles.flagOptionsRow}>
            {FLAG_OPTIONS.map(option => (
              <TouchableOpacity
                key={option.reason}
                style={[styles.flagOption, flagReason === option.reason && styles.flagOptionSelected]}
                onPress={() => setFlagReason(option.reason)}
              >
                <ThemedText style={[styles.flagOptionText, flagReason === option.reason && styles.flagOptionTextSelected]}>
                  {option.label}
                </ThemedText>
              </TouchableOpacity>
            ))}
          </View>
          <TextInput
            style={[styles.flagInput, { color: Colors[colorScheme].text }]}
            placeholder="Add details (optional)"
            placeholderTextColor={PlaceholderText}
            value={flagText}
            onChangeText={setFlagText}
            multiline
          />
          <TouchableOpacity
            style={[styles.flagSubmitButton, (!flagReason || flagSubmitting) && styles.flagSubmitButtonDisabled]}
            onPress={handleFlagSubmit}
            disabled={!flagReason || flagSubmitting}
          >
            <ThemedText style={styles.flagSubmitButtonText}>
              {flagSubmitting ? 'Submitting...' : 'Submit flag'}
            </ThemedText>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity onPress={() => setFlagOpen(true)} style={styles.rowWithGap}>
          <MaterialIcons name="flag" size={14} color={Colors[colorScheme].text} style={{ opacity: 0.5 }} />
          <ThemedText style={styles.flagToggleText}>Flag this explanation</ThemedText>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  rowWithGap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  flagSection: {
    marginBottom: 24,
  },
  flagToggleText: {
    fontSize: 13,
    opacity: 0.5,
  },
  flagSubmittedText: {
    fontSize: 13,
    opacity: 0.6,
  },
  flagPanel: {
    padding: 14,
    borderRadius: 10,
    backgroundColor: SurfaceSubtle,
    gap: 10,
  },
  flagPanelTitle: {
    fontSize: 13,
    fontWeight: '600',
    opacity: 0.7,
  },
  flagOptionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  flagOption: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: OutlineSubtle,
  },
  flagOptionSelected: {
    backgroundColor: DestructiveColor,
    borderColor: DestructiveColor,
  },
  flagOptionText: {
    fontSize: 13,
    opacity: 0.8,
  },
  flagOptionTextSelected: {
    color: '#fff',
    opacity: 1,
  },
  flagInput: {
    borderWidth: 1,
    borderColor: OutlineSubtle,
    borderRadius: 8,
    padding: 10,
    fontSize: 13,
    minHeight: 44,
  },
  flagSubmitButton: {
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: DestructiveColor,
  },
  flagSubmitButtonDisabled: {
    opacity: 0.5,
  },
  flagSubmitButtonText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
});
