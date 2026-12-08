import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import Purchases, { CustomerInfo, PurchasesPackage } from 'react-native-purchases';

import { logger } from '@/utils/logger';

// Thin wrapper over RevenueCat so the rest of the app never touches the
// SDK directly - and so web / unconfigured builds degrade to "no store,
// free tier only" instead of throwing.
//
// The client's view of Pro status is for UI only. The server re-checks
// with RevenueCat itself before serving Pro-only work (utils/aiAccess.ts),
// so nothing here needs to be tamper-proof.

// Public SDK keys (appl_... / goog_...) - safe to ship in the bundle.
// The secret key lives only on the server as REVENUECAT_SECRET_KEY.
const IOS_API_KEY = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY;
const ANDROID_API_KEY = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;
export const PRO_ENTITLEMENT_ID = process.env.EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID || 'pro';

const WEB_USER_ID_KEY = 'lightbulb:web-user-id';

export type PurchaseOutcome = 'purchased' | 'cancelled';

function platformApiKey(): string | undefined {
  if (Platform.OS === 'ios') return IOS_API_KEY;
  if (Platform.OS === 'android') return ANDROID_API_KEY;
  // Web has no App Store / Play billing; Pro is bought in the mobile app.
  return undefined;
}

function randomId(): string {
  const cryptoObj = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (cryptoObj?.randomUUID) return cryptoObj.randomUUID();
  return Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
}

export function hasProEntitlement(info: CustomerInfo | null | undefined): boolean {
  return Boolean(info?.entitlements.active[PRO_ENTITLEMENT_ID]);
}

class PurchasesService {
  private configured = false;
  private webUserId: string | null = null;
  // Last Pro status the SDK reported - lets AI requests send the server a
  // "just upgraded" hint without an extra SDK round trip per request.
  private lastKnownPro = false;

  get knownPro(): boolean {
    return this.lastKnownPro;
  }

  // Headers every paid AI request carries (see utils/aiAccess.ts).
  async getRequestHeaders(): Promise<Record<string, string>> {
    const headers: Record<string, string> = { 'X-Lightbulb-User-Id': await this.getUserId() };
    if (this.lastKnownPro) {
      headers['X-Lightbulb-Pro-Hint'] = '1';
    }
    return headers;
  }

  // True when this build can actually sell Pro (native + key present).
  isAvailable(): boolean {
    return Boolean(platformApiKey());
  }

  // Idempotent - safe to call from app start and again lazily.
  init(): void {
    if (this.configured) return;
    const apiKey = platformApiKey();
    if (!apiKey) return;
    try {
      Purchases.configure({ apiKey });
      this.configured = true;
    } catch (error) {
      logger.error('RevenueCat configure failed:', error);
    }
  }

  // Sent with every paid AI request so the server can meter the free tier
  // and look up Pro status. The RevenueCat anonymous id when the SDK is
  // available; otherwise a random per-install id (never tied to identity).
  async getUserId(): Promise<string> {
    this.init();
    if (this.configured) {
      try {
        return await Purchases.getAppUserID();
      } catch (error) {
        logger.error('RevenueCat getAppUserID failed, using local id:', error);
      }
    }
    return this.getLocalUserId();
  }

  private async getLocalUserId(): Promise<string> {
    if (this.webUserId) return this.webUserId;
    const stored = await AsyncStorage.getItem(WEB_USER_ID_KEY).catch(() => null);
    if (stored) {
      this.webUserId = stored;
      return stored;
    }
    const created = `web:${randomId()}`;
    this.webUserId = created;
    await AsyncStorage.setItem(WEB_USER_ID_KEY, created).catch(() => undefined);
    return created;
  }

  async isPro(): Promise<boolean> {
    this.init();
    if (!this.configured) return false;
    try {
      this.lastKnownPro = hasProEntitlement(await Purchases.getCustomerInfo());
      return this.lastKnownPro;
    } catch (error) {
      logger.error('RevenueCat getCustomerInfo failed:', error);
      return false;
    }
  }

  async getPackages(): Promise<PurchasesPackage[]> {
    this.init();
    if (!this.configured) return [];
    const offerings = await Purchases.getOfferings();
    return offerings.current?.availablePackages ?? [];
  }

  async purchase(pkg: PurchasesPackage): Promise<PurchaseOutcome> {
    try {
      const { customerInfo } = await Purchases.purchasePackage(pkg);
      this.lastKnownPro = hasProEntitlement(customerInfo);
      if (!this.lastKnownPro) {
        throw new Error('Purchase completed but Pro is not active yet. Try Restore Purchases.');
      }
      return 'purchased';
    } catch (error: any) {
      if (error?.userCancelled) return 'cancelled';
      throw error;
    }
  }

  // Required by App Store review for anything sold via IAP.
  async restore(): Promise<boolean> {
    this.init();
    if (!this.configured) return false;
    this.lastKnownPro = hasProEntitlement(await Purchases.restorePurchases());
    return this.lastKnownPro;
  }

  // Fires on purchase, restore, renewal, and expiry. Returns an unsubscribe.
  onProStatusChange(callback: (isPro: boolean) => void): () => void {
    this.init();
    if (!this.configured) return () => undefined;
    const listener = (info: CustomerInfo) => {
      this.lastKnownPro = hasProEntitlement(info);
      callback(this.lastKnownPro);
    };
    Purchases.addCustomerInfoUpdateListener(listener);
    return () => {
      Purchases.removeCustomerInfoUpdateListener(listener);
    };
  }
}

export const purchasesService = new PurchasesService();
