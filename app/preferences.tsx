import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Link, useFocusEffect } from 'expo-router';
import { ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CityPicker, cityName } from '@/components/CityPicker';
import { PaywallModal } from '@/components/PaywallModal';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { CITY_CENTERS } from '@/constants/cityCenters';
import { Region } from '@/constants/newsConfig';
import { SPORT_LABELS, teamsFor } from '@/constants/sports';
import { AccentColor, Colors, HeadlineFont, OnAccent, OutlineSubtle } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useThemePreference } from '@/hooks/theme-preference';
import { useProStatus } from '@/hooks/use-pro-status';
import { aiConsentService } from '@/services/aiConsentService';
import { crossLeanService } from '@/services/crossLeanService';
import { featureFlagsService } from '@/services/featureFlagsService';
import { notificationService } from '@/services/notificationService';
import { homeSpot } from '@/services/homeSpot';
import { findNeighborhood, Neighborhood, suggestNeighborhoods } from '@/utils/neighborhoods';
import { purchasesService } from '@/services/purchasesService';
import { ThemePreference } from '@/services/themePreferenceService';
import { AgeRange, GenderIdentity, preferencesService, UserPreferences } from '@/services/preferencesService';

type PoliticalStandpoint = NonNullable<UserPreferences['politicalStandpoint']>;

const APPEARANCE_OPTIONS: ChipOption<ThemePreference>[] = [
  { value: 'system', label: 'System', accessibilityLabel: 'System appearance', icon: 'brightness-auto' },
  { value: 'light', label: 'Light', accessibilityLabel: 'Light appearance', icon: 'light-mode' },
  { value: 'dark', label: 'Dark', accessibilityLabel: 'Dark appearance', icon: 'dark-mode' },
];

// Title over a heavy rule, like the sections on the front page.
function Section({ title, children }: { title: string; children: ReactNode }) {
  const colors = Colors[useColorScheme() ?? 'light'];
  return (
    <View style={[styles.section, { borderTopColor: colors.text }]}>
      <ThemedText style={styles.sectionTitle} accessibilityRole="header">{title}</ThemedText>
      {children}
    </View>
  );
}

interface ChipOption<T> {
  value: T;
  label: string;
  icon?: 'brightness-auto' | 'light-mode' | 'dark-mode';
  accessibilityLabel?: string;
}

// A labeled row of small choices.
function Chips<T extends string>({ label, options, selected, fill, onSelect }: { label?: string; options: ChipOption<T>[]; selected?: T; fill?: boolean; onSelect: (value: T) => void }) {
  const colors = Colors[useColorScheme() ?? 'light'];
  return (
    <View style={styles.field}>
      {label && <ThemedText style={styles.fieldLabel}>{label}</ThemedText>}
      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {options.map(option => {
          const isSelected = option.value === selected;
          return (
            <TouchableOpacity
              key={option.value}
              style={[styles.chip, fill && styles.chipFill, isSelected && styles.chipSelected]}
              hitSlop={{ top: 4, bottom: 4 }}
              onPress={() => onSelect(option.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={option.accessibilityLabel}
            >
              {option.icon && <MaterialIcons name={option.icon} size={16} color={isSelected ? OnAccent : colors.icon} />}
              <Text style={[styles.chipText, { color: isSelected ? OnAccent : colors.text }, isSelected && styles.chipTextSelected]}>{option.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const POLITICS: ChipOption<PoliticalStandpoint>[] = [
  { value: 'progressive', label: 'Progressive' },
  { value: 'liberal', label: 'Liberal' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'conservative', label: 'Conservative' },
  { value: 'libertarian', label: 'Libertarian' },
];
const AGES: ChipOption<AgeRange>[] = (['18-24', '25-34', '35-44', '45-54', '55-64', '65+'] as const).map(value => ({ value, label: value }));
const GENDERS: ChipOption<GenderIdentity>[] = [
  { value: 'woman', label: 'Woman' },
  { value: 'man', label: 'Man' },
  { value: 'non-binary', label: 'Non-binary' },
];

export default function PreferencesScreen() {
  const [preferences, setPreferences] = useState<UserPreferences>({});
  const [aiAllowed, setAiAllowed] = useState(false);
  const [crossLeanCount, setCrossLeanCount] = useState(0);
  const [dailyDigestEnabled, setDailyDigestEnabled] = useState(false);
  const [digestPermissionDenied, setDigestPermissionDenied] = useState(false);
  // Only offered once the server can send them; one already on can always be turned off.
  const [alertsOffered, setAlertsOffered] = useState(false);
  const colorScheme = useColorScheme() ?? 'light';
  const proStatus = useProStatus();
  const { preference: themePreference, setPreference: setThemePreference } = useThemePreference();
  const [paywallVisible, setPaywallVisible] = useState(false);
  const [cityPickerVisible, setCityPickerVisible] = useState(false);
  const insets = useSafeAreaInsets();
  const [restoreMessage, setRestoreMessage] = useState<string | null>(null);
  // The neighborhood for "nearest first", as typed and as found.
  const [neighborhood, setNeighborhood] = useState('');
  const suggestions = useMemo(() => suggestNeighborhoods(preferences.location ?? 'unspecified', neighborhood), [preferences.location, neighborhood]);
  const [savedSpot, setSavedSpot] = useState<{ name: string; region: Region } | null>(null);
  const [spotMessage, setSpotMessage] = useState<string | null>(null);

  useEffect(() => {
    crossLeanService.getMonthlyCount().then(setCrossLeanCount);
    notificationService.isDailyDigestEnabled().then(setDailyDigestEnabled);
    featureFlagsService.getFlags().then(flags => setAlertsOffered(flags.alertsEnabled));
  }, []);

  // On every visit, since the city can also be picked on the front page.
  useFocusEffect(
    useCallback(() => {
      loadPreferences();
    }, [])
  );

  const loadPreferences = async () => {
    const prefs = await preferencesService.getPreferences();
    setPreferences(prefs);
    setSavedSpot(await homeSpot.get());
    setAiAllowed((await aiConsentService.get()) === 'allowed');
  };

  const handleDailyDigestToggle = async (value: boolean) => {
    const outcome = await notificationService.setDailyDigestEnabled(value);
    setDailyDigestEnabled(outcome === 'ok' && value);
    setDigestPermissionDenied(outcome === 'permission-denied');
  };

  const handleAiToggle = async (value: boolean) => {
    await aiConsentService.set(value ? 'allowed' : 'denied');
    setAiAllowed(value);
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
    setCityPickerVisible(false);
    const newPrefs = {
      ...preferences,
      location: preferences.location === location ? undefined : location,
    };
    setPreferences(newPrefs);
    await preferencesService.savePreferences(newPrefs);
  };

  // A neighborhood picked from the list is saved as is; anything else (a
  // zip code, a spelling the list doesn't have) is looked up.
  const handleNeighborhood = async (picked?: Neighborhood) => {
    const city = preferences.location;
    if (!city || (!picked && !neighborhood.trim())) return;
    const known = picked ?? findNeighborhood(city, neighborhood);
    if (known) {
      const spot = { name: known.name, region: city, lat: known.lat, lng: known.lng };
      await homeSpot.set(spot);
      setSavedSpot(spot);
      setNeighborhood('');
      setSpotMessage(null);
      return;
    }
    setSpotMessage('Looking…');
    const result = await homeSpot.find(neighborhood, city, cityName(city));
    if (result.status === 'found') {
      await homeSpot.set(result.spot);
      setSavedSpot(result.spot);
      setNeighborhood('');
      setSpotMessage(null);
    } else {
      setSpotMessage(result.status === 'unavailable' ? "Couldn't look that up. Check your connection and try again." : `Couldn't find "${neighborhood.trim()}" in ${cityName(city)}.`);
    }
  };

  const handleClearNeighborhood = async () => {
    await homeSpot.set(null);
    setSavedSpot(null);
    setSpotMessage(null);
  };

  const handleGenderChange = async (gender: GenderIdentity) => {
    const newPrefs = {
      ...preferences,
      gender: preferences.gender === gender ? undefined : gender,
    };
    setPreferences(newPrefs);
    await preferencesService.savePreferences(newPrefs);
  };

  const hiddenTeams = preferences.hiddenTeams ?? [];
  const handleTeamToggle = async (team: string) => {
    const newPrefs = {
      ...preferences,
      hiddenTeams: hiddenTeams.includes(team) ? hiddenTeams.filter(t => t !== team) : [...hiddenTeams, team],
    };
    setPreferences(newPrefs);
    await preferencesService.savePreferences(newPrefs);
  };

  const teams = teamsFor(preferences.location ?? 'unspecified');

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
      <ScrollView style={styles.scrollView} contentContainerStyle={[styles.scrollContent, { paddingTop: 4, paddingBottom: insets.bottom + 32 }]}>
        <ThemedText type="title" style={styles.title}>Preferences</ThemedText>

        <Section title="Your city">
          <TouchableOpacity
            style={styles.cityRow}
            onPress={() => setCityPickerVisible(true)}
            accessibilityRole="button"
            accessibilityLabel={preferences.location ? `Your city: ${cityName(preferences.location)}. Change city` : 'Choose your city'}
          >
            <ThemedText style={styles.cityName}>{preferences.location ? cityName(preferences.location) : 'Choose your city'}</ThemedText>
            <MaterialIcons name="chevron-right" size={26} color={Colors[colorScheme].icon} />
          </TouchableOpacity>
          {preferences.location && CITY_CENTERS[preferences.location] && (
            <View style={styles.field}>
              <ThemedText style={styles.fieldLabel}>Your neighborhood</ThemedText>
              {savedSpot?.region === preferences.location ? (
                <View style={styles.spotRow}>
                  <ThemedText style={styles.spotName}>{savedSpot.name}</ThemedText>
                  <TouchableOpacity onPress={handleClearNeighborhood} accessibilityRole="button" accessibilityLabel={`Remove ${savedSpot.name}`} hitSlop={8}>
                    <MaterialIcons name="close" size={20} color={Colors[colorScheme].icon} />
                  </TouchableOpacity>
                </View>
              ) : (
                <>
                  <View style={styles.spotRow}>
                    <TextInput
                      style={[styles.spotInput, { color: Colors[colorScheme].text, borderColor: OutlineSubtle }]}
                      value={neighborhood}
                      onChangeText={text => {
                        setNeighborhood(text);
                        setSpotMessage(null);
                      }}
                      onSubmitEditing={() => handleNeighborhood()}
                      placeholder={preferences.location === 'philadelphia' ? 'e.g. Fishtown' : 'Neighborhood or zip code'}
                      placeholderTextColor={Colors[colorScheme].icon}
                      returnKeyType="done"
                      autoCorrect={false}
                      accessibilityLabel="Your neighborhood"
                    />
                    {neighborhood.trim() ? (
                      <TouchableOpacity style={styles.spotSave} onPress={() => handleNeighborhood()} accessibilityRole="button" accessibilityLabel={`Save ${neighborhood.trim()}`}>
                        <Text style={styles.spotSaveText}>Save</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                  {suggestions.length > 0 && (
                    <ThemedText style={styles.credit}>Neighborhoods © OpenStreetMap contributors</ThemedText>
                  )}
                  {suggestions.map(place => (
                      <TouchableOpacity key={place.name} style={styles.suggestion} onPress={() => handleNeighborhood(place)} accessibilityRole="button" accessibilityLabel={`Choose ${place.name}`}>
                        <MaterialIcons name="place" size={18} color={Colors[colorScheme].icon} />
                        <ThemedText style={styles.suggestionText}>{place.name}</ThemedText>
                      </TouchableOpacity>
                    ))}
                </>
              )}
              <ThemedText style={styles.note}>
                {spotMessage ?? 'Gets its own page, and puts the closest places first. It stays on this phone.'}
              </ThemedText>
            </View>
          )}
          {/* Alerts need the phone: nothing shows where they can't be sent. */}
          {!notificationService.isSupported() ? null : alertsOffered || dailyDigestEnabled ? (
            <View style={styles.toggleRow}>
              <View style={styles.toggleText}>
                <ThemedText style={styles.toggleLabel}>Morning alert</ThemedText>
                <ThemedText style={styles.note}>
                  One local story that affects you, at most once a day. Our server keeps your city and an alert ID
                  while this is on.
                </ThemedText>
              </View>
              <Switch
                value={dailyDigestEnabled}
                onValueChange={handleDailyDigestToggle}
                trackColor={{ true: AccentColor }}
                accessibilityLabel="Morning alert"
              />
            </View>
          ) : null}
          {digestPermissionDenied && (
            <ThemedText style={styles.note}>
              Notifications are turned off for Lightbulb in your device settings. Enable them there, then try again
              here.
            </ThemedText>
          )}
        </Section>

        {teams.length > 0 && (
          <Section title="Sports">
            <ThemedText style={styles.note}>The teams in your Sports section. Turn them all off to hide it.</ThemedText>
            <View style={[styles.field, styles.chips]}>
              {teams.map(team => {
                const picked = !hiddenTeams.includes(team.name);
                return (
                  <TouchableOpacity
                    key={team.name}
                    style={[styles.chip, picked && styles.chipSelected]}
                    hitSlop={{ top: 4, bottom: 4 }}
                    onPress={() => handleTeamToggle(team.name)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: picked }}
                    accessibilityLabel={`${SPORT_LABELS[team.sport]}: ${team.name}`}
                  >
                    <Text style={[styles.chipText, { color: picked ? OnAccent : Colors[colorScheme].text }, picked && styles.chipTextSelected]}>{team.name}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </Section>
        )}

        <Section title="About you">
          <ThemedText style={styles.note}>All optional. Helps explain why a story matters to you. Tap again to clear.</ThemedText>
          <Chips label="Age" fill options={AGES} selected={preferences.ageRange} onSelect={handleAgeRangeChange} />
          <Chips label="Gender" options={GENDERS} selected={preferences.gender} onSelect={handleGenderChange} />
          <Chips label="Politics" options={POLITICS} selected={preferences.politicalStandpoint} onSelect={handlePoliticalStandpointChange} />
          {preferences.politicalStandpoint && (
            <ThemedText style={[styles.note, styles.crossLean]}>
              {crossLeanCount === 0
                ? "You haven't read from a differently-leaning source this month."
                : `You've read from ${crossLeanCount} differently-leaning ${crossLeanCount === 1 ? 'source' : 'sources'} this month.`}
            </ThemedText>
          )}
          <View style={[styles.toggleRow, styles.aiRow]}>
            <View style={styles.toggleText}>
              <ThemedText style={styles.toggleLabel}>Personalize with AI</ThemedText>
              <ThemedText style={styles.note}>
                Sends your city and the choices above to our AI provider, Anthropic, to explain stories for you. Off
                means general explanations.
              </ThemedText>
            </View>
            <Switch
              value={aiAllowed}
              onValueChange={handleAiToggle}
              trackColor={{ true: AccentColor }}
              accessibilityLabel="Personalize with AI"
            />
          </View>
          <View style={styles.privacyRow}>
            <MaterialIcons name="lock" size={14} color={Colors[colorScheme].icon} style={styles.privacyIcon} />
            <ThemedText style={[styles.note, styles.privacyText]}>
              Saved on this phone, and never sold or shared with advertisers.
            </ThemedText>
          </View>
        </Section>

        <Section title="Appearance">
          <Chips options={APPEARANCE_OPTIONS} selected={themePreference} onSelect={setThemePreference} />
        </Section>

        {(proStatus.paywallEnabled || proStatus.isPro) && (
          <Section title="Lightbulb Pro">
            {proStatus.isPro ? (
              <View style={styles.proRow}>
                <MaterialIcons name="check-circle" size={18} color={Colors[colorScheme].accent} />
                <ThemedText style={styles.proStatusText}>
                  Pro is active - unlimited AI explanations and the daily briefing.
                </ThemedText>
              </View>
            ) : (
              <>
                <ThemedText style={styles.note}>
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
            {restoreMessage && <ThemedText style={styles.note}>{restoreMessage}</ThemedText>}
          </Section>
        )}

        <Section title="Legal">
          <Link href="/privacy" style={styles.legalLink}>
            <ThemedText style={styles.legalLinkText}>Privacy Policy</ThemedText>
          </Link>
          <Link href="/terms" style={styles.legalLink}>
            <ThemedText style={styles.legalLinkText}>Terms of Service</ThemedText>
          </Link>
        </Section>
      </ScrollView>

      <CityPicker
        visible={cityPickerVisible}
        selected={preferences.location}
        onPick={handleLocationChange}
        onClose={() => setCityPickerVisible(false)}
      />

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
    paddingHorizontal: 16,
  },
  title: {
    marginBottom: 14,
  },
  section: {
    borderTopWidth: 3,
    paddingTop: 10,
    marginBottom: 28,
  },
  sectionTitle: {
    fontFamily: HeadlineFont,
    fontSize: 21,
    lineHeight: 28,
    letterSpacing: -0.4,
  },
  note: {
    fontSize: 13,
    lineHeight: 18,
    opacity: 0.65,
  },
  cityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
  },
  spotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 6,
  },
  spotSave: {
    backgroundColor: AccentColor,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  spotSaveText: {
    color: OnAccent,
    fontSize: 15,
    fontWeight: '700',
  },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: OutlineSubtle,
  },
  suggestionText: {
    fontSize: 16,
  },
  credit: {
    fontSize: 11,
    opacity: 0.55,
    marginTop: 2,
  },
  spotName: {
    fontSize: 17,
    fontWeight: '600',
  },
  spotInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  cityName: {
    fontSize: 17,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: OutlineSubtle,
    paddingTop: 12,
  },
  aiRow: {
    marginTop: 16,
  },
  toggleText: {
    flex: 1,
  },
  toggleLabel: {
    fontSize: 17,
  },
  field: {
    marginTop: 12,
  },
  fieldLabel: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    marginBottom: 6,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  crossLean: {
    marginTop: 10,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: OutlineSubtle,
  },
  // All on one line, sharing the width.
  chipFill: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 0,
  },
  chipSelected: {
    backgroundColor: AccentColor,
    borderColor: AccentColor,
  },
  chipText: {
    fontSize: 14,
  },
  chipTextSelected: {
    fontWeight: '600',
  },
  privacyRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 14,
  },
  privacyIcon: {
    marginTop: 2,
  },
  privacyText: {
    flex: 1,
  },
  legalLink: {
    paddingVertical: 10,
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
    color: OnAccent,
    fontSize: 16,
    fontWeight: '600',
  },
  legalLinkText: {
    fontSize: 15,
    textDecorationLine: 'underline',
  },
});
