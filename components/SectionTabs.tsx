import { useEffect, useRef } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';

import { PaperSection, SectionId } from '@/constants/sections';
import { AccentColor, HeadlineFont } from '@/constants/theme';
import { ThemedText } from './themed-text';

interface SectionTabsProps {
  sections: PaperSection[];
  current: SectionId;
  onSelect: (id: SectionId) => void;
}

// The paper's index: a row of section names that scrolls sideways once
// there are too many to fit.
export function SectionTabs({ sections, current, onSelect }: SectionTabsProps) {
  const row = useRef<ScrollView>(null);
  const lefts = useRef<Partial<Record<SectionId, number>>>({});

  // Keep the current one in view, with a bit of the one before it showing.
  useEffect(() => {
    const left = lefts.current[current];
    if (left !== undefined) row.current?.scrollTo({ x: Math.max(0, left - 40), animated: true });
  }, [current]);

  return (
    <ScrollView ref={row} horizontal showsHorizontalScrollIndicator={false} style={styles.row} accessibilityRole="tablist">
      {sections.map(section => {
        const selected = section.id === current;
        return (
          <TouchableOpacity
            key={section.id}
            style={styles.tab}
            onLayout={event => { lefts.current[section.id] = event.nativeEvent.layout.x; }}
            onPress={() => onSelect(section.id)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={section.label}
          >
            <ThemedText style={[styles.label, !selected && styles.faded]}>{section.label}</ThemedText>
            {selected && <View style={styles.underline} />}
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    flexGrow: 1,
    flexShrink: 1,
  },
  tab: {
    height: 34,
    justifyContent: 'center',
    marginRight: 18,
  },
  label: {
    fontFamily: HeadlineFont,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: -0.2,
  },
  faded: {
    opacity: 0.6,
  },
  underline: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 2,
    height: 3,
    backgroundColor: AccentColor,
  },
});
