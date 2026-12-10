import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Image, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { feedServesRegion, isLocalFeed, REGION_LABELS } from '@/constants/newsConfig';
import { AccentColor, Colors, Divider, OnAccent, SecondaryActionColor } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { RegionBucket } from '@/services/preferencesService';
import { describeSourceTrust, findFeedConfig } from '@/utils/sourceTrust';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

interface FilterMenuProps {
  visible: boolean;
  onClose: () => void;
  rssSources: string[];
  redditSources: string[];
  selectedSources: Set<string>;
  onToggleSource: (source: string) => void;
  onSelectAll: () => void;
  onClearAll: () => void;
  // Only sources whose localRegion matches this get grouped into
  // "Local News" - a reader's own region, not a filter on national
  // sources. A hyperlocal source for a *different* city than the reader's
  // simply doesn't appear here at all, rather than showing every city's
  // local sources to everyone regardless of where they actually are.
  readerRegion: RegionBucket;
}

export function FilterMenu({
  visible,
  onClose,
  rssSources,
  redditSources,
  selectedSources,
  onToggleSource,
  onSelectAll,
  onClearAll,
  readerRegion,
}: FilterMenuProps) {
  const colorScheme = useColorScheme() ?? 'light';

  // §17.4: sources tagged with a localRegion get their own section instead
  // of blending into the national outlet list.
  const localSources = rssSources.filter(source => {
    const feed = findFeedConfig(source);
    return !!feed && feedServesRegion(feed, readerRegion);
  });
  // A source tagged for a *different* city than the reader's own region
  // is neither national nor "the reader's local" - it's simply not shown,
  // rather than either bucket.
  const nationalSources = rssSources.filter(source => {
    const feed = findFeedConfig(source);
    return !feed || !isLocalFeed(feed);
  });

  const renderSourceRow = (source: string) => {
    const trust = findFeedConfig(source)?.trust;
    return (
      <TouchableOpacity
        key={source}
        style={styles.sourceItem}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          onToggleSource(source);
        }}
      >
        <View style={[
          styles.checkbox,
          selectedSources.has(source) && styles.checkboxSelected,
          { borderColor: Colors[colorScheme].border }
        ]}>
          {selectedSources.has(source) && (
            <MaterialIcons name="check" size={16} color={OnAccent} />
          )}
        </View>
        <View style={styles.sourceTextContainer}>
          <ThemedText style={styles.sourceName}>{source}</ThemedText>
          {trust && (
            <ThemedText style={styles.sourceTrust}>{describeSourceTrust(trust)}</ThemedText>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <TouchableOpacity 
          style={styles.clickableOverlay}
          activeOpacity={1}
          onPress={onClose}
        />
        <ThemedView style={styles.modalContent}>
          <View style={styles.header}>
            <ThemedText type="title">Filter Sources</ThemedText>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <MaterialIcons name="close" size={24} color={Colors[colorScheme].text} />
            </TouchableOpacity>
          </View>

          <View style={styles.actionButtons}>
            <TouchableOpacity
              style={[styles.actionButton, styles.selectAllButton]}
              onPress={onSelectAll}
            >
              <Text style={styles.selectAllButtonText}>Select All</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionButton, styles.clearAllButton]}
              onPress={onClearAll}
            >
              <Text style={styles.clearAllButtonText}>Clear All</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.scrollView}>
            {localSources.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionTitleContainer}>
                  <MaterialIcons name="place" size={18} color={Colors[colorScheme].text} style={styles.sectionTitleIcon} />
                  <ThemedText type="defaultSemiBold" style={styles.sectionTitle}>
                    Local News · {readerRegion !== 'unspecified' ? REGION_LABELS[readerRegion] : ''}
                  </ThemedText>
                </View>
                <ThemedText style={styles.methodologyNote}>
                  Hyperlocal coverage for your region - change it in Preferences to see a
                  different city&apos;s local sources here instead.
                </ThemedText>
                {localSources.map(source => {
                  return (
                    <View key={source}>
                      {renderSourceRow(source)}
                    </View>
                  );
                })}
              </View>
            )}

            {nationalSources.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionTitleContainer}>
                  <MaterialIcons name="newspaper" size={18} color={Colors[colorScheme].text} style={styles.sectionTitleIcon} />
                  <ThemedText type="defaultSemiBold" style={styles.sectionTitle}>
                    News Outlets
                  </ThemedText>
                </View>
                <ThemedText style={styles.methodologyNote}>
                  We show a few factual signals per source below, not a single trust score.
                </ThemedText>
                {nationalSources.map(renderSourceRow)}
              </View>
            )}

            {redditSources.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionTitleContainer}>
                  <Image 
                    source={{ uri: 'https://www.redditstatic.com/desktop2x/img/favicon/favicon-32x32.png' }} 
                    style={styles.sectionIcon}
                  />
                  <ThemedText type="defaultSemiBold" style={styles.sectionTitle}>
                    Reddit Communities
                  </ThemedText>
                </View>
                {redditSources.map(source => (
                  <TouchableOpacity
                    key={source}
                    style={styles.sourceItem}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      onToggleSource(source);
                    }}
                  >
                    <View style={[
                      styles.checkbox,
                      selectedSources.has(source) && styles.checkboxSelected,
                      { borderColor: Colors[colorScheme].border }
                    ]}>
                      {selectedSources.has(source) && (
                        <MaterialIcons name="check" size={16} color={OnAccent} />
                      )}
                    </View>
                    <ThemedText style={styles.sourceName}>{source}</ThemedText>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </ScrollView>

          <TouchableOpacity
            style={styles.applyButton}
            onPress={onClose}
          >
            <Text style={styles.applyButtonText}>Apply Filter</Text>
          </TouchableOpacity>
        </ThemedView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  clickableOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  modalContent: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '80%',
    paddingBottom: 40,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Divider,
  },
  closeButton: {
    padding: 8,
  },
  actionButtons: {
    flexDirection: 'row',
    padding: 16,
    gap: 12,
  },
  actionButton: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  selectAllButton: {
    backgroundColor: AccentColor,
  },
  selectAllButtonText: {
    color: OnAccent,
    fontWeight: '600',
    fontSize: 14,
  },
  clearAllButton: {
    backgroundColor: SecondaryActionColor,
  },
  clearAllButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 14,
  },
  scrollView: {
    flex: 1,
  },
  section: {
    padding: 16,
  },
  sectionTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionIcon: {
    width: 20,
    height: 20,
    marginRight: 8,
  },
  sectionTitleIcon: {
    marginRight: 8,
  },
  sectionTitle: {
    fontSize: 16,
  },
  sourceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    marginRight: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxSelected: {
    backgroundColor: AccentColor,
    borderColor: AccentColor,
  },
  sourceTextContainer: {
    flex: 1,
  },
  sourceName: {
    fontSize: 15,
  },
  sourceTrust: {
    fontSize: 11,
    opacity: 0.55,
    marginTop: 2,
  },
  methodologyNote: {
    fontSize: 12,
    opacity: 0.6,
    marginBottom: 12,
    lineHeight: 16,
  },
  applyButton: {
    margin: 16,
    marginTop: 8,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    backgroundColor: AccentColor,
  },
  applyButtonText: {
    color: OnAccent,
    fontSize: 16,
    fontWeight: '600',
  },
});