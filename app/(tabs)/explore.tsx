import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';

import { PaywallModal } from '@/components/PaywallModal';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { CITY_REGIONS, Region, REGION_LABELS } from '@/constants/newsConfig';
import { AccentColor, Colors, OutlineSubtle, SurfaceSubtle } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useThemePreference } from '@/hooks/theme-preference';
import { useProStatus } from '@/hooks/use-pro-status';
import { crossLeanService } from '@/services/crossLeanService';
import { notificationService } from '@/services/notificationService';
import { purchasesService } from '@/services/purchasesService';
import { ThemePreference } from '@/services/themePreferenceService';
import { AgeRange, GenderIdentity, preferencesService, UserPreferences } from '@/services/preferencesService';

type PoliticalStandpoint = NonNullable<UserPreferences['politicalStandpoint']>;

// One selected look for every choice on this screen, light and dark.
const SELECTED_FILL = `${AccentColor}1F`;

const APPEARANCE_OPTIONS: { value: ThemePreference; label: string; icon: 'brightness-auto' | 'light-mode' | 'dark-mode' }[] = [
  { value: 'system', label: 'System', icon: 'brightness-auto' },
  { value: 'light', label: 'Light', icon: 'light-mode' },
  { value: 'dark', label: 'Dark', icon: 'dark-mode' },
];

export default function ExploreScreen() {
  const [preferences, setPreferences] = useState<UserPreferences>({});
  const [crossLeanCount, setCrossLeanCount] = useState(0);
  const [dailyDigestEnabled, setDailyDigestEnabled] = useState(false);
  const [digestPermissionDenied, setDigestPermissionDenied] = useState(false);
  const colorScheme = useColorScheme() ?? 'light';
  const proStatus = useProStatus();
  const { preference: themePreference, setPreference: setThemePreference } = useThemePreference();
  const [paywallVisible, setPaywallVisible] = useState(false);
  const [restoreMessage, setRestoreMessage] = useState<string | null>(null);

  useEffect(() => {
    loadPreferences();
    crossLeanService.getMonthlyCount().then(setCrossLeanCount);
    notificationService.isDailyDigestEnabled().then(setDailyDigestEnabled);
  }, []);

  const loadPreferences = async () => {
    const prefs = await preferencesService.getPreferences();
    setPreferences(prefs);
  };

  const handleDailyDigestToggle = async (value: boolean) => {
    const outcome = await notificationService.setDailyDigestEnabled(value);
    setDailyDigestEnabled(outcome === 'ok' && value);
    setDigestPermissionDenied(outcome === 'permission-denied');
  };

  const handlePoliticalStandpointChange = async (standpoint: PoliticalStandpoint) => {
    const newPrefs = {
      ...preferences,
      politicalStandpoint: preferences.politicalStandpoint === standpoint ? undefined : standpoint,
    };
    setPreferences(newPrefs);
    await preferencesService.savePreferences(newPrefs);
  };

  const handleAgeRangeChange = async (ageRange: AgeRange) => {
    const newPrefs = {
      ...preferences,
      ageRange: preferences.ageRange === ageRange ? undefined : ageRange,
    };
    setPreferences(newPrefs);
    await preferencesService.savePreferences(newPrefs);
  };

  const handleLocationChange = async (location: Region) => {
    const newPrefs = {
      ...preferences,
      location: preferences.location === location ? undefined : location,
    };
    setPreferences(newPrefs);
    await preferencesService.savePreferences(newPrefs);
  };

  const handleGenderChange = async (gender: GenderIdentity) => {
    const newPrefs = {
      ...preferences,
      gender: preferences.gender === gender ? undefined : gender,
    };
    setPreferences(newPrefs);
    await preferencesService.savePreferences(newPrefs);
  };

  // "Prefer not to say" isn't a stored value of its own (see
  // preferencesService.ts) - it just clears the field, same end state as
  // never having set it. Always tappable, never shown as "selected."
  const handleClearGender = async () => {
    const newPrefs = { ...preferences, gender: undefined };
    setPreferences(newPrefs);
    await preferencesService.savePreferences(newPrefs);
  };

  const politicalOptions: { value: PoliticalStandpoint; label: string; description: string }[] = [
    {
      value: 'progressive',
      label: 'Progressive',
      description: 'Social justice, environmental action, structural reform',
    },
    {
      value: 'liberal',
      label: 'Liberal',
      description: 'Individual rights, social programs, regulated markets',
    },
    {
      value: 'moderate',
      label: 'Moderate',
      description: 'Balanced approach, case-by-case evaluation',
    },
    {
      value: 'conservative',
      label: 'Conservative',
      description: 'Traditional values, limited government, free markets',
    },
    {
      value: 'libertarian',
      label: 'Libertarian',
      description: 'Individual liberty, minimal government intervention',
    },
  ];

  const ageRangeOptions: AgeRange[] = ['18-24', '25-34', '35-44', '45-54', '55-64', '65+'];

  const genderOptions: { value: GenderIdentity; label: string }[] = [
    { value: 'woman', label: 'Woman' },
    { value: 'man', label: 'Man' },
    { value: 'non-binary', label: 'Non-binary' },
  ];

  // Cities with local news first (alphabetical), then the broad regions
  // for everyone else.
  const locationOptions: { value: Region; label: string }[] = [
    ...CITY_REGIONS.map(value => ({ value, label: value === 'bay-area' ? 'San Francisco Bay Area' : REGION_LABELS[value] })).sort((a, b) =>
      a.label.localeCompare(b.label)
    ),
    { value: 'northeast', label: 'Northeast (other)' },
    { value: 'midwest', label: 'Midwest (other)' },
    { value: 'south', label: 'South (other)' },
    { value: 'west', label: 'West (other)' },
    { value: 'outside-us', label: 'Outside the U.S.' },
  ];

  const handleRestore = async () => {
    setRestoreMessage(null);
    try {
      const restored = await purchasesService.restore();
      proStatus.setIsPro(restored);
      setRestoreMessage(restored ? 'Lightbulb Pro restored.' : 'No previous purchase found for this store account.');
    } catch {
      setRestoreMessage('Restore failed. Check your connection and try again.');
    }
  };

  const handleProUnlocked = () => {
    proStatus.setIsPro(true);
    setPaywallVisible(false);
  };

  return (
    <ThemedView style={styles.container}>
      <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
        <ThemedView style={styles.header}>
          <ThemedText type="title">Settings</ThemedText>
          <ThemedText style={styles.subtitle}>
            Personalize how news impacts are explained to you
          </ThemedText>
        </ThemedView>

        <ThemedView style={styles.section}>
          <ThemedView style={styles.dataUseBox}>
            <MaterialIcons name="lock" size={16} color={Colors[colorScheme].text} style={styles.dataUseIcon} />
            <ThemedText style={styles.dataUseText}>
              Nothing below is ever sold or shared with advertisers. These preferences stay
              on this device, and only a broad, bucketed version (never your exact answers) is
              sent to our AI provider when you request a summary — used for that one purpose,
              nothing else. See the Privacy Policy in the Legal section below for details.
            </ThemedText>
          </ThemedView>
        </ThemedView>

        <ThemedView style={styles.section}>
          <ThemedText type="subtitle" style={styles.sectionTitle}>
            Political Perspective
          </ThemedText>
          <ThemedText style={styles.sectionDescription}>
            Get impact analysis tailored to your viewpoint while maintaining factual reporting
          </ThemedText>

          <View style={styles.optionsContainer}>
            {politicalOptions.map((option) => {
              const isSelected = preferences.politicalStandpoint === option.value;
              return (
                <TouchableOpacity
                  key={option.value}
                  style={[
                    styles.optionButton,
                    {
                      backgroundColor: isSelected
                        ? SELECTED_FILL
                        : colorScheme === 'dark'
                        ? '#2C2C2E'
                        : '#F2F2F7',
                      borderColor: isSelected ? AccentColor : 'transparent',
                    },
                  ]}
                  onPress={() => handlePoliticalStandpointChange(option.value)}
                >
                  <Text
                    style={[
                      styles.optionLabel,
                      { color: Colors[colorScheme].text },
                    ]}
                  >
                    {option.label}
                  </Text>
                  <Text
                    style={[
                      styles.optionDescription,
                      {
                        color: Colors[colorScheme].text,
                        opacity: isSelected ? 0.8 : 0.6,
                      },
                    ]}
                  >
                    {option.description}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {preferences.politicalStandpoint && (
            <ThemedView style={styles.infoBox}>
              <ThemedText style={styles.infoText}>
                ℹ️ Impact analysis will be tailored to a {preferences.politicalStandpoint}{' '}
                perspective while maintaining objectivity in summaries and credibility
                assessments.
              </ThemedText>
            </ThemedView>
          )}

          {preferences.politicalStandpoint && (
            <ThemedView style={styles.crossLeanBox}>
              <ThemedText style={styles.crossLeanText}>
                {crossLeanCount === 0
                  ? "You haven't read from a differently-leaning source this month."
                  : `You've read from ${crossLeanCount} differently-leaning ${crossLeanCount === 1 ? 'source' : 'sources'} this month.`}
              </ThemedText>
            </ThemedView>
          )}
        </ThemedView>

        <ThemedView style={styles.section}>
          <ThemedText type="subtitle" style={styles.sectionTitle}>
            Age Range
          </ThemedText>
          <ThemedText style={styles.sectionDescription}>
            Helps provide age-appropriate context and relevance
          </ThemedText>

          <View style={styles.ageRangeContainer}>
            {ageRangeOptions.map((range) => {
              const isSelected = preferences.ageRange === range;
              return (
                <TouchableOpacity
                  key={range}
                  style={[
                    styles.ageRangeButton,
                    {
                      backgroundColor: isSelected
                        ? SELECTED_FILL
                        : colorScheme === 'dark'
                        ? '#2C2C2E'
                        : '#F2F2F7',
                      borderColor: isSelected ? AccentColor : 'transparent',
                    },
                  ]}
                  onPress={() => handleAgeRangeChange(range)}
                >
                  <Text
                    style={[
                      styles.ageRangeText,
                      { color: Colors[colorScheme].text },
                    ]}
                  >
                    {range}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ThemedView>

        <ThemedView style={styles.section}>
          <ThemedText type="subtitle" style={styles.sectionTitle}>
            Gender
          </ThemedText>
          <ThemedText style={styles.sectionDescription}>
            Optional - helps tailor relevance for stories where it matters. Never assumed if
            left blank.
          </ThemedText>

          <View style={styles.ageRangeContainer}>
            {genderOptions.map((option) => {
              const isSelected = preferences.gender === option.value;
              return (
                <TouchableOpacity
                  key={option.value}
                  style={[
                    styles.ageRangeButton,
                    {
                      backgroundColor: isSelected
                        ? SELECTED_FILL
                        : colorScheme === 'dark'
                        ? '#2C2C2E'
                        : '#F2F2F7',
                      borderColor: isSelected ? AccentColor : 'transparent',
                    },
                  ]}
                  onPress={() => handleGenderChange(option.value)}
                >
                  <Text
                    style={[
                      styles.ageRangeText,
                      { color: Colors[colorScheme].text },
                    ]}
                  >
                    {option.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity
              style={[
                styles.ageRangeButton,
                {
                  backgroundColor: colorScheme === 'dark' ? '#2C2C2E' : '#F2F2F7',
                  borderColor: 'transparent',
                },
              ]}
              onPress={handleClearGender}
            >
              <Text style={[styles.ageRangeText, { color: Colors[colorScheme].text }]}>
                Prefer not to say
              </Text>
            </TouchableOpacity>
          </View>
        </ThemedView>

        <ThemedView style={styles.section}>
          <ThemedText type="subtitle" style={styles.sectionTitle}>
            Your city
          </ThemedText>
          <ThemedText style={styles.sectionDescription}>
            Adds your city&apos;s local news to your feed. Most of these outlets let Lightbulb read
            the whole article, so explanations are more detailed. In New York, Chicago and
            Washington, D.C., local outlets don&apos;t allow that, so explanations use their
            summaries. Only the city is stored, never your exact location.
          </ThemedText>

          <View style={styles.ageRangeContainer}>
            {locationOptions.map((option) => {
              const isSelected = preferences.location === option.value;
              return (
                <TouchableOpacity
                  key={option.value}
                  style={[
                    styles.ageRangeButton,
                    {
                      backgroundColor: isSelected
                        ? SELECTED_FILL
                        : colorScheme === 'dark'
                        ? '#2C2C2E'
                        : '#F2F2F7',
                      borderColor: isSelected ? AccentColor : 'transparent',
                    },
                  ]}
                  onPress={() => handleLocationChange(option.value)}
                >
                  <Text
                    style={[
                      styles.ageRangeText,
                      { color: Colors[colorScheme].text },
                    ]}
                  >
                    {option.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ThemedView>

        <ThemedView style={styles.section}>
          <ThemedText type="subtitle" style={styles.sectionTitle}>
            Appearance
          </ThemedText>
          <View style={styles.segmented} accessibilityRole="radiogroup">
            {APPEARANCE_OPTIONS.map(option => {
              const selected = themePreference === option.value;
              return (
                <TouchableOpacity
                  key={option.value}
                  style={[styles.segment, selected && styles.segmentSelected]}
                  onPress={() => setThemePreference(option.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${option.label} appearance`}
                >
                  <MaterialIcons
                    name={option.icon}
                    size={18}
                    color={selected ? AccentColor : Colors[colorScheme].icon}
                  />
                  <ThemedText style={[styles.segmentLabel, selected && styles.segmentLabelSelected]}>
                    {option.label}
                  </ThemedText>
                </TouchableOpacity>
              );
            })}
          </View>
        </ThemedView>

        <ThemedView style={styles.section}>
          <ThemedText type="subtitle" style={styles.sectionTitle}>
            Morning Alert
          </ThemedText>
          <ThemedText style={styles.sectionDescription}>
            One local story that affects you, at most once a day. Pick a city above to get
            it; without one, it&apos;s a simple reminder. To send it, our server keeps your
            city and an alert ID for this phone, and deletes both when you turn it off.
          </ThemedText>

          {notificationService.isSupported() ? (
            <View style={styles.toggleRow}>
              <ThemedText style={styles.toggleLabel}>Alert me in the morning</ThemedText>
              <Switch value={dailyDigestEnabled} onValueChange={handleDailyDigestToggle} />
            </View>
          ) : (
            <ThemedText style={styles.unavailableText}>
              Not available on web - open the app on iOS or Android to enable this.
            </ThemedText>
          )}

          {digestPermissionDenied && (
            <ThemedView style={styles.infoBox}>
              <ThemedText style={styles.infoText}>
                Notifications are turned off for Lightbulb in your device settings. Enable them
                there, then try again here.
              </ThemedText>
            </ThemedView>
          )}
        </ThemedView>

        {(proStatus.paywallEnabled || proStatus.isPro) && (
          <ThemedView style={styles.section}>
            <ThemedText type="subtitle" style={styles.sectionTitle}>
              Lightbulb Pro
            </ThemedText>
            {proStatus.isPro ? (
              <View style={styles.proRow}>
                <MaterialIcons name="check-circle" size={18} color={AccentColor} />
                <ThemedText style={styles.proStatusText}>
                  Pro is active - unlimited AI explanations and the daily briefing.
                </ThemedText>
              </View>
            ) : (
              <>
                <ThemedText style={styles.sectionDescription}>
                  Free includes {proStatus.freeDailyLimit} AI explanations a day. Pro unlocks unlimited
                  explanations and your daily audio briefing.
                </ThemedText>
                <TouchableOpacity style={styles.proButton} onPress={() => setPaywallVisible(true)}>
                  <Text style={styles.proButtonText}>See Pro plans</Text>
                </TouchableOpacity>
              </>
            )}
            {proStatus.storeAvailable && (
              <TouchableOpacity onPress={handleRestore} style={styles.legalLink}>
                <ThemedText style={styles.legalLinkText}>Restore Purchases</ThemedText>
              </TouchableOpacity>
            )}
            {restoreMessage && <ThemedText style={styles.unavailableText}>{restoreMessage}</ThemedText>}
          </ThemedView>
        )}

        <ThemedView style={styles.section}>
          <ThemedText type="subtitle" style={styles.sectionTitle}>
            Coming Soon
          </ThemedText>
          <ThemedText style={styles.comingSoonText}>
            • Custom interests and topics
            {'\n'}• More hyperlocal city coverage
          </ThemedText>
        </ThemedView>

        <ThemedView style={styles.section}>
          <ThemedText type="subtitle" style={styles.sectionTitle}>
            Legal
          </ThemedText>
          <Link href="/privacy" style={styles.legalLink}>
            <ThemedText style={styles.legalLinkText}>Privacy Policy</ThemedText>
          </Link>
          <Link href="/terms" style={styles.legalLink}>
            <ThemedText style={styles.legalLinkText}>Terms of Service</ThemedText>
          </Link>
        </ThemedView>
      </ScrollView>

      <PaywallModal
        visible={paywallVisible}
        onClose={() => setPaywallVisible(false)}
        onProUnlocked={handleProUnlocked}
        freeDailyLimit={proStatus.freeDailyLimit}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 80,
    paddingBottom: 40,
  },
  header: {
    paddingHorizontal: 20,
    marginBottom: 32,
  },
  subtitle: {
    fontSize: 15,
    opacity: 0.7,
    marginTop: 8,
  },
  section: {
    paddingHorizontal: 20,
    marginBottom: 32,
  },
  sectionTitle: {
    marginBottom: 8,
  },
  sectionDescription: {
    fontSize: 14,
    opacity: 0.7,
    marginBottom: 16,
    lineHeight: 20,
  },
  optionsContainer: {
    gap: 12,
  },
  optionButton: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 2,
  },
  optionLabel: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  optionDescription: {
    fontSize: 13,
    lineHeight: 18,
  },
  ageRangeContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  ageRangeButton: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 20,
    borderWidth: 2,
    minWidth: 90,
    alignItems: 'center',
  },
  ageRangeText: {
    fontSize: 15,
    fontWeight: '600',
  },
  dataUseBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 16,
    borderRadius: 12,
    backgroundColor: 'rgba(52, 199, 89, 0.1)',
  },
  dataUseIcon: {
    marginTop: 2,
  },
  dataUseText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 20,
    opacity: 0.9,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  toggleLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
  unavailableText: {
    fontSize: 13,
    opacity: 0.6,
    fontStyle: 'italic',
  },
  infoBox: {
    marginTop: 16,
    padding: 16,
    borderRadius: 12,
    backgroundColor: 'rgba(59, 130, 246, 0.1)',
  },
  infoText: {
    fontSize: 13,
    lineHeight: 20,
    opacity: 0.9,
  },
  crossLeanBox: {
    marginTop: 12,
    padding: 16,
    borderRadius: 12,
    backgroundColor: SurfaceSubtle,
  },
  crossLeanText: {
    fontSize: 13,
    lineHeight: 20,
    opacity: 0.7,
  },
  comingSoonText: {
    fontSize: 14,
    opacity: 0.5,
    lineHeight: 24,
  },
  legalLink: {
    paddingVertical: 12,
  },
  segmented: {
    flexDirection: 'row',
    gap: 8,
  },
  segment: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: OutlineSubtle,
  },
  segmentSelected: {
    borderColor: AccentColor,
    backgroundColor: SELECTED_FILL,
  },
  segmentLabel: {
    fontSize: 15,
  },
  segmentLabelSelected: {
    fontWeight: '600',
  },
  proRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  proStatusText: {
    fontSize: 14,
    flex: 1,
    lineHeight: 20,
  },
  proButton: {
    backgroundColor: AccentColor,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  proButtonText: {
    // Dark on amber - white on #F59E0B fails contrast (~2:1).
    color: '#11181C',
    fontSize: 16,
    fontWeight: '600',
  },
  legalLinkText: {
    fontSize: 15,
    textDecorationLine: 'underline',
  },
});
