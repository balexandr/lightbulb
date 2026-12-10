import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import * as Haptics from 'expo-haptics';
import { useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, TouchableOpacity, View } from 'react-native';

import { GENERAL_LENS_PRESET, LensPreset } from '@/constants/lensPresets';
import { AccentColor, Colors, OutlineSubtle, SurfaceSubtle } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { PreferenceBucket } from '@/services/preferencesService';
import { AIExplanation, RelevanceLayer } from '@/types/news';
import { describeImpact, lensPresetsExcluding } from '@/utils/lensPresets';
import { diffWords } from '@/utils/storyClustering';
import { ThemedText } from './themed-text';
import { WordDiff } from './WordDiff';

interface LensCompareSectionProps {
  explanation: AIExplanation;
  bucket?: PreferenceBucket;
  // §19.1 "See It As"/"compare to the generic version" - a read-only cache
  // peek the caller (IlluminateModal, via app/(tabs)/index.tsx) wires to
  // aiService.peekRelevance. The only contract this section relies on:
  // "may return null, never generates." IlluminateModal only renders this
  // component at all when a peek function is available, so it's required
  // here rather than optional.
  onPeekLens: (lensBucket: PreferenceBucket) => Promise<RelevanceLayer | null>;
}

// 'loading' while a peek is in flight, 'empty' when the lookup came back
// with nothing cached yet - distinct from not having been tapped at all
// (absent from this record), so the UI can tell "never asked" from
// "asked, nothing there."
type LensResultState = 'loading' | 'empty' | RelevanceLayer;

export function LensCompareSection({ explanation, bucket, onPeekLens }: LensCompareSectionProps) {
  const colorScheme = useColorScheme() ?? 'light';
  // Keyed by preset.id (stable, never shown to the user) rather than
  // preset.label - keying by display text would silently merge two
  // lenses into one state slot if a future label edit ever collided.
  const [lensResults, setLensResults] = useState<Record<string, LensResultState>>({});
  // Bumped every time a preset's tap-state changes (collapse or a fresh
  // peek starting) so a peek that resolves after the user has already
  // collapsed or re-tapped that chip knows it's stale and skips writing
  // its result back in - without this, a slow peek the user cancelled
  // could silently pop the card back open once it finally resolves.
  const requestEpoch = useRef<Record<string, number>>({});

  // Tapping an untapped lens peeks it; tapping one that's already showing
  // (including 'loading') collapses it and discards any in-flight peek's
  // result when it eventually arrives.
  const handleLensTap = async (preset: LensPreset) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (lensResults[preset.id] !== undefined) {
      requestEpoch.current[preset.id] = (requestEpoch.current[preset.id] ?? 0) + 1;
      setLensResults(prev => {
        const next = { ...prev };
        delete next[preset.id];
        return next;
      });
      return;
    }
    const epoch = (requestEpoch.current[preset.id] ?? 0) + 1;
    requestEpoch.current[preset.id] = epoch;
    setLensResults(prev => ({ ...prev, [preset.id]: 'loading' }));
    const result = await onPeekLens(preset.bucket);
    if (requestEpoch.current[preset.id] !== epoch) {
      return;
    }
    setLensResults(prev => ({ ...prev, [preset.id]: result ?? 'empty' }));
  };

  const presets = lensPresetsExcluding(bucket);

  return (
    <View style={styles.section}>
      <View style={[styles.sectionHeader, styles.rowWithGap]}>
        <MaterialIcons name="compare-arrows" size={16} color={Colors[colorScheme].text} />
        <ThemedText type="defaultSemiBold" style={styles.sectionTitle}>Compare How This Reads</ThemedText>
      </View>
      <ThemedText style={styles.compareHint}>
        See this same story as it reads to another lens, when it&apos;s already been generated for this article -
        this never generates a new one, so some may have nothing to show yet.
      </ThemedText>
      <View style={styles.lensChipsRow}>
        {presets.map(preset => (
          <TouchableOpacity
            key={preset.id}
            style={[styles.lensChip, lensResults[preset.id] !== undefined && styles.lensChipActive]}
            onPress={() => handleLensTap(preset)}
          >
            <ThemedText style={styles.lensChipText}>{preset.label}</ThemedText>
          </TouchableOpacity>
        ))}
      </View>
      {presets.map(preset => {
        const result = lensResults[preset.id];
        if (result === undefined) {
          return null;
        }
        return (
          <View key={preset.id} style={styles.lensResult}>
            {result === 'loading' ? (
              <ActivityIndicator size="small" color={Colors[colorScheme].tint} />
            ) : result === 'empty' ? (
              <ThemedText style={styles.lensResultEmpty}>
                Not generated for this article yet - nothing to compare.
              </ThemedText>
            ) : preset.id === GENERAL_LENS_PRESET.id ? (
              <>
                <ThemedText style={styles.lensResultLabel}>Without your preferences:</ThemedText>
                <WordDiff
                  tokens={diffWords(describeImpact(explanation.impact), describeImpact(result.impact))}
                  style={styles.lensResultText}
                />
              </>
            ) : (
              <>
                <ThemedText style={styles.lensResultLabel}>How this reads to a {preset.label} reader:</ThemedText>
                <ThemedText style={styles.lensResultText}>{describeImpact(result.impact)}</ThemedText>
              </>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  rowWithGap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  section: {
    marginBottom: 24,
  },
  sectionHeader: {
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
  },
  compareHint: {
    fontSize: 12,
    lineHeight: 17,
    opacity: 0.6,
    marginBottom: 10,
  },
  lensChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  lensChip: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: OutlineSubtle,
  },
  lensChipActive: {
    borderColor: AccentColor,
    backgroundColor: `${AccentColor}40`,
  },
  lensChipText: {
    fontSize: 12,
  },
  lensResult: {
    marginTop: 10,
    padding: 12,
    borderRadius: 10,
    backgroundColor: SurfaceSubtle,
  },
  lensResultLabel: {
    fontSize: 12,
    fontWeight: '600',
    opacity: 0.7,
    marginBottom: 4,
  },
  lensResultText: {
    fontSize: 13,
    lineHeight: 19,
    opacity: 0.85,
  },
  lensResultEmpty: {
    fontSize: 12,
    opacity: 0.5,
  },
});
