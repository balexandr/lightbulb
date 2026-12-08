import { parseBoolEnv, parseNonNegativeIntEnv } from '@/utils/env';

// Server-only paywall settings. Everything here is off unless
// PAYWALL_ENABLED=true, so this code can ship before the App Store /
// Play Console / RevenueCat products exist without changing behavior for
// anyone - flip the env var on Render once the store side is live.

export const DEFAULT_FREE_DAILY_ILLUMINATIONS = 3;
export const DEFAULT_ENTITLEMENT_ID = 'pro';

export interface PaywallConfig {
  enabled: boolean;
  freeDailyIlluminations: number;
  // RevenueCat *secret* API key (sk_...) - server only, never shipped in
  // the app bundle. The app uses the separate public per-platform keys.
  revenueCatSecretKey: string | undefined;
  entitlementId: string;
}

export function getPaywallConfig(): PaywallConfig {
  return {
    enabled: parseBoolEnv(process.env.PAYWALL_ENABLED, false),
    freeDailyIlluminations: parseNonNegativeIntEnv(
      process.env.FREE_DAILY_ILLUMINATIONS,
      DEFAULT_FREE_DAILY_ILLUMINATIONS
    ),
    revenueCatSecretKey: process.env.REVENUECAT_SECRET_KEY || undefined,
    entitlementId: process.env.REVENUECAT_ENTITLEMENT_ID || DEFAULT_ENTITLEMENT_ID,
  };
}
