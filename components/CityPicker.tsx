import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Modal, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CITY_REGIONS, Region, REGION_LABELS } from '@/constants/newsConfig';
import { AccentColor, Colors, HeadlineFont, OnAccent } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

export function cityName(region: Region): string {
  if (region === 'bay-area') return 'San Francisco';
  const broad: Partial<Record<Region, string>> = { northeast: 'Northeast', midwest: 'Midwest', south: 'South', west: 'West', 'outside-us': 'Outside the U.S.' };
  return broad[region] ?? REGION_LABELS[region];
}

const CITIES = [...CITY_REGIONS].sort((a, b) => cityName(a).localeCompare(cityName(b)));
const ELSEWHERE: Region[] = ['northeast', 'midwest', 'south', 'west', 'outside-us'];

interface CityPickerProps {
  visible: boolean;
  selected?: Region;
  // The very first screen a new reader sees.
  firstRun?: boolean;
  onPick: (region: Region) => void;
  onClose: () => void;
}

// Every city on one screen, in two columns like a newspaper index.
export function CityPicker({ visible, selected, firstRun = false, onPick, onClose }: CityPickerProps) {
  const colors = Colors[useColorScheme() ?? 'light'];
  const insets = useSafeAreaInsets();

  const renderRegion = (region: Region) => {
    const isSelected = region === selected;
    return (
      <TouchableOpacity
        key={region}
        style={[styles.city, { borderBottomColor: colors.border }]}
        onPress={() => onPick(region)}
        accessibilityRole="radio"
        accessibilityState={{ selected: isSelected }}
      >
        <View style={[styles.name, isSelected && styles.nameSelected]}>
          <ThemedText style={[styles.nameText, isSelected && styles.nameTextSelected]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            {cityName(region)}
          </ThemedText>
        </View>
      </TouchableOpacity>
    );
  };

  // Alphabetical down each column, not across.
  const renderColumns = (regions: Region[]) => {
    const half = Math.ceil(regions.length / 2);
    return (
      <View style={styles.columns} accessibilityRole="radiogroup">
        <View style={styles.column}>{regions.slice(0, half).map(renderRegion)}</View>
        <View style={styles.column}>{regions.slice(half).map(renderRegion)}</View>
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <ThemedView style={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <ThemedText type="title" style={styles.title} accessibilityRole="header">
              {firstRun ? 'Which city’s news?' : 'Your city'}
            </ThemedText>
            <ThemedText style={styles.subtitle}>
              {firstRun ? 'See the local stories that affect you.' : 'Where your local news comes from.'}
            </ThemedText>
          </View>
          {firstRun ? (
            <TouchableOpacity onPress={onClose} style={styles.close} accessibilityRole="button">
              <ThemedText style={styles.skip}>Skip</ThemedText>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Close">
              <MaterialIcons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
          )}
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 24 }}>
          <View style={[styles.rule, { backgroundColor: colors.text }]} />
          {renderColumns(CITIES)}
          <ThemedText style={styles.elsewhere}>Not listed?</ThemedText>
          <View style={[styles.rule, { backgroundColor: colors.text }]} />
          {renderColumns(ELSEWHERE)}
          <ThemedText style={styles.note}>
            Explanations have more detail where newsrooms let us read the whole article. In New York, Chicago, and
            Washington, D.C., they use each outlet&apos;s summary.
          </ThemedText>
        </ScrollView>
      </ThemedView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingTop: 24, paddingBottom: 16, paddingHorizontal: 20 },
  headerText: { flex: 1 },
  title: { fontSize: 28, lineHeight: 34 },
  subtitle: { fontSize: 14, lineHeight: 20, opacity: 0.7, marginTop: 2 },
  close: { minWidth: 44, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  skip: { textDecorationLine: 'underline' },
  rule: { height: 3 },
  columns: { flexDirection: 'row', gap: 20 },
  column: { flex: 1 },
  city: { minHeight: 44, justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  name: { alignSelf: 'flex-start', maxWidth: '100%' },
  nameSelected: { backgroundColor: AccentColor, paddingHorizontal: 6, marginLeft: -6 },
  nameText: { fontSize: 16 },
  nameTextSelected: { color: OnAccent, fontWeight: '600' },
  elsewhere: { fontFamily: HeadlineFont, fontSize: 18, marginTop: 24, marginBottom: 6 },
  note: { fontSize: 12, lineHeight: 17, opacity: 0.6, marginTop: 16 },
});
