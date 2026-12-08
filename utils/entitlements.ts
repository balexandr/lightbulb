import { MemoryCache } from '@/utils/memoryCache';

// Server-side source of truth for "has this user paid". The app's own
// RevenueCat SDK state is only used for UI - anything the client says
// about itself can be forged, so the API routes ask RevenueCat directly.
//
// Plain console, not utils/logger.ts - see utils/sharedCache.ts for why.

export type EntitlementStatus = 'pro' | 'free' | 'unknown';

const REVENUECAT_API_BASE = 'https://api.revenuecat.com/v1';
const REQUEST_TIMEOUT_MS = 5000;

// Positive results cached longer than negative ones: a paying user is
// very unlikely to stop being one within 10 minutes, but a free user who
// just bought Pro should see it take effect within seconds, not minutes.
const proCache = new MemoryCache<true>(10 * 60 * 1000, 5000);
const freeCache = new MemoryCache<true>(15 * 1000, 5000);

// Only ids the app's RevenueCat SDK actually produces are worth asking
// RevenueCat about. Web/no-SDK clients send a locally generated `web:` id
// (see services/purchasesService.ts) that RevenueCat has never seen -
// and GET /subscribers creates a subscriber record for unknown ids, so
// skipping those also avoids filling the RevenueCat project with junk.
export function isRevenueCatAppUserId(userId: string): boolean {
  return userId.startsWith('$RCAnonymousID:');
}

interface RevenueCatEntitlement {
  expires_date: string | null;
  grace_period_expires_date?: string | null;
}

interface RevenueCatSubscriberResponse {
  subscriber?: { entitlements?: Record<string, RevenueCatEntitlement> };
}

export function isEntitlementActive(entitlement: RevenueCatEntitlement | undefined, now: number): boolean {
  if (!entitlement) return false;
  // null expires_date = non-expiring (lifetime) purchase.
  if (entitlement.expires_date === null) return true;
  const expires = Date.parse(entitlement.expires_date);
  const grace = entitlement.grace_period_expires_date ? Date.parse(entitlement.grace_period_expires_date) : NaN;
  // Billing-retry grace period keeps access, matching the SDK's own view.
  const effective = Math.max(Number.isNaN(expires) ? 0 : expires, Number.isNaN(grace) ? 0 : grace);
  return effective > now;
}

export async function getEntitlementStatus(
  userId: string,
  secretKey: string,
  entitlementId: string,
  {
    fetchImpl = fetch,
    now = Date.now(),
    skipFreeCache = false,
  }: { fetchImpl?: typeof fetch; now?: number; skipFreeCache?: boolean } = {}
): Promise<EntitlementStatus> {
  if (!isRevenueCatAppUserId(userId)) return 'free';
  if (proCache.get(userId, now)) return 'pro';
  // skipFreeCache: the client says it just became Pro (purchase/restore),
  // so a cached "free" from seconds ago is likely stale. The client can't
  // forge access with this - it only forces a fresh RevenueCat lookup.
  if (!skipFreeCache && freeCache.get(userId, now)) return 'free';

  try {
    const response = await fetchImpl(`${REVENUECAT_API_BASE}/subscribers/${encodeURIComponent(userId)}`, {
      headers: { Authorization: `Bearer ${secretKey}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      console.error(`RevenueCat subscriber lookup failed (${response.status})`);
      return 'unknown';
    }
    const body: RevenueCatSubscriberResponse = await response.json();
    const active = isEntitlementActive(body.subscriber?.entitlements?.[entitlementId], now);
    if (active) {
      proCache.set(userId, true, now);
      return 'pro';
    }
    freeCache.set(userId, true, now);
    return 'free';
  } catch (error) {
    console.error('RevenueCat subscriber lookup errored:', error);
    return 'unknown';
  }
}
