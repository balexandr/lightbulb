import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { PurchasesPackage } from 'react-native-purchases';

import { AccentColor, Colors, Divider, SurfaceSubtle } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { purchasesService } from '@/services/purchasesService';
import { logger } from '@/utils/logger';
import { getApiBaseUrl } from '@/utils/networkUtils';
import { PaywallReason } from '@/utils/paywallError';
import { Bulb } from './Bulb';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

interface PaywallModalProps {
  visible: boolean;
  onClose: () => void;
  // Called once Pro is confirmed active (purchase or restore).
  onProUnlocked: () => void;
  reason?: PaywallReason | null;
  freeDailyLimit: number;
}

const PRO_BENEFITS = [
  'Unlimited AI explanations, every day',
  'Your personalized daily audio briefing',
  'Supports independent, ad-free news',
];

// Store package types -> a plain label. Anything custom falls back to the
// product's own store title.
const PACKAGE_LABELS: Record<string, string> = {
  ANNUAL: 'Yearly',
  MONTHLY: 'Monthly',
  WEEKLY: 'Weekly',
  LIFETIME: 'Lifetime',
};

const PERIOD_SUFFIX: Record<string, string> = {
  ANNUAL: '/ year',
  MONTHLY: '/ month',
  WEEKLY: '/ week',
};

function headline(reason: PaywallReason | null | undefined, freeDailyLimit: number): string {
  if (reason === 'daily_limit') {
    return freeDailyLimit === 0
      ? 'AI explanations are part of Lightbulb Pro.'
      : `You've used today's ${freeDailyLimit} free AI explanations.`;
  }
  if (reason === 'pro_feature') {
    return 'The daily briefing is part of Lightbulb Pro.';
  }
  return 'Get more out of Lightbulb.';
}

// App Store Guideline 3.1.2 requires a subscription paywall to show the
// price, billing period, auto-renewal terms, Restore, and links to the
// Terms and Privacy Policy - all of which are here, deliberately.
export function PaywallModal({ visible, onClose, onProUnlocked, reason, freeDailyLimit }: PaywallModalProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const textColor = Colors[colorScheme].text;
  const storeAvailable = purchasesService.isAvailable();

  const [packages, setPackages] = useState<PurchasesPackage[]>([]);
  const [loadingPackages, setLoadingPackages] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !storeAvailable) return;
    let active = true;
    setMessage(null);
    setLoadingPackages(true);
    purchasesService
      .getPackages()
      .then(result => {
        if (active) setPackages(result);
      })
      .catch(error => {
        logger.error('Error loading Pro packages:', error);
        if (active) setMessage("Couldn't load prices. Check your connection and try again.");
      })
      .finally(() => {
        if (active) setLoadingPackages(false);
      });
    return () => {
      active = false;
    };
  }, [visible, storeAvailable]);

  const handlePurchase = async (pkg: PurchasesPackage) => {
    setBusy(true);
    setMessage(null);
    try {
      const outcome = await purchasesService.purchase(pkg);
      if (outcome === 'purchased') {
        onProUnlocked();
      }
    } catch (error: any) {
      logger.error('Purchase failed:', error);
      setMessage(error?.message ?? 'Purchase failed. You have not been charged.');
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const restored = await purchasesService.restore();
      if (restored) {
        onProUnlocked();
      } else {
        setMessage('No previous Lightbulb Pro purchase was found for this store account.');
      }
    } catch (error: any) {
      logger.error('Restore failed:', error);
      setMessage(error?.message ?? 'Restore failed. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const openLegal = (path: 'privacy' | 'terms') => {
    WebBrowser.openBrowserAsync(`${getApiBaseUrl()}/${path}`).catch(error =>
      logger.error('Error opening legal page:', error)
    );
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <ThemedView style={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerTitleRow}>
            <Bulb size={22} color={Colors[colorScheme].accent} />
            <ThemedText type="title" style={styles.headerTitle}>Lightbulb Pro</ThemedText>
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeButton} accessibilityLabel="Close">
            <MaterialIcons name="close" size={24} color={textColor} />
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.content} contentContainerStyle={styles.contentInner}>
          <ThemedText type="subtitle" style={styles.headline}>{headline(reason, freeDailyLimit)}</ThemedText>
          <ThemedText style={styles.subhead}>
            The news feed, filters, and coverage comparison stay free forever. Pro unlocks the AI.
          </ThemedText>

          <View style={styles.benefits}>
            {PRO_BENEFITS.map(benefit => (
              <View key={benefit} style={styles.benefitRow}>
                <MaterialIcons name="check-circle" size={18} color={Colors[colorScheme].accent} />
                <ThemedText style={styles.benefitText}>{benefit}</ThemedText>
              </View>
            ))}
          </View>

          {!storeAvailable ? (
            <ThemedView style={styles.infoBox}>
              <ThemedText style={styles.infoText}>
                Lightbulb Pro is available in the iOS and Android apps. You still get{' '}
                {freeDailyLimit} free AI explanations every day here.
              </ThemedText>
            </ThemedView>
          ) : loadingPackages ? (
            <ActivityIndicator style={styles.loader} color={Colors[colorScheme].accent} />
          ) : packages.length === 0 && !message ? (
            <ThemedView style={styles.infoBox}>
              <ThemedText style={styles.infoText}>{"Pro isn't available to buy right now. Try again later."}</ThemedText>
            </ThemedView>
          ) : (
            packages.map(pkg => (
              <TouchableOpacity
                key={pkg.identifier}
                style={[styles.packageButton, busy && styles.disabled]}
                onPress={() => handlePurchase(pkg)}
                disabled={busy}
                accessibilityLabel={`Subscribe ${PACKAGE_LABELS[pkg.packageType] ?? pkg.product.title} for ${pkg.product.priceString}`}
              >
                <ThemedText style={styles.packageLabel}>
                  {PACKAGE_LABELS[pkg.packageType] ?? pkg.product.title}
                </ThemedText>
                <ThemedText style={styles.packagePrice}>
                  {pkg.product.priceString} {PERIOD_SUFFIX[pkg.packageType] ?? ''}
                </ThemedText>
              </TouchableOpacity>
            ))
          )}

          {busy && <ActivityIndicator style={styles.loader} color={Colors[colorScheme].accent} />}
          {message && <ThemedText style={styles.message}>{message}</ThemedText>}

          {storeAvailable && (
            <TouchableOpacity onPress={handleRestore} disabled={busy} style={styles.restoreButton}>
              <ThemedText style={styles.restoreText}>Restore Purchases</ThemedText>
            </TouchableOpacity>
          )}

          {storeAvailable && (
            <ThemedText style={styles.fineprint}>
              Subscriptions renew automatically at the price shown until cancelled. Payment is charged
              to your App Store or Google Play account. Cancel anytime in your store account settings
              at least 24 hours before the current period ends.
            </ThemedText>
          )}

          <View style={styles.legalRow}>
            <TouchableOpacity onPress={() => openLegal('terms')}>
              <ThemedText style={styles.legalLink}>Terms of Service</ThemedText>
            </TouchableOpacity>
            <ThemedText style={styles.legalDot}>·</ThemedText>
            <TouchableOpacity onPress={() => openLegal('privacy')}>
              <ThemedText style={styles.legalLink}>Privacy Policy</ThemedText>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </ThemedView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingTop: 60,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Divider,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 22,
  },
  closeButton: {
    padding: 8,
  },
  content: {
    flex: 1,
  },
  contentInner: {
    padding: 20,
    paddingBottom: 48,
  },
  headline: {
    marginBottom: 8,
  },
  subhead: {
    fontSize: 14,
    opacity: 0.7,
    lineHeight: 20,
    marginBottom: 20,
  },
  benefits: {
    gap: 10,
    marginBottom: 24,
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  benefitText: {
    fontSize: 15,
    flex: 1,
  },
  packageButton: {
    borderWidth: 2,
    borderColor: AccentColor,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  disabled: {
    opacity: 0.5,
  },
  packageLabel: {
    fontSize: 16,
    fontWeight: '600',
  },
  packagePrice: {
    fontSize: 16,
  },
  loader: {
    marginVertical: 16,
  },
  message: {
    fontSize: 14,
    textAlign: 'center',
    marginVertical: 8,
    opacity: 0.8,
  },
  infoBox: {
    padding: 16,
    borderRadius: 12,
    backgroundColor: SurfaceSubtle,
    marginBottom: 12,
  },
  infoText: {
    fontSize: 14,
    lineHeight: 20,
  },
  restoreButton: {
    alignSelf: 'center',
    padding: 12,
  },
  restoreText: {
    fontSize: 15,
    textDecorationLine: 'underline',
  },
  fineprint: {
    fontSize: 12,
    opacity: 0.6,
    lineHeight: 17,
    marginTop: 8,
    textAlign: 'center',
  },
  legalRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: 16,
  },
  legalLink: {
    fontSize: 13,
    textDecorationLine: 'underline',
  },
  legalDot: {
    fontSize: 13,
    opacity: 0.5,
  },
});
