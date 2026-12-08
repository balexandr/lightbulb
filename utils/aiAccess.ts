import { getClientIp } from '@/utils/clientIp';
import { DailyQuota } from '@/utils/dailyQuota';
import { EntitlementStatus, getEntitlementStatus } from '@/utils/entitlements';
import { getPaywallConfig, PaywallConfig } from '@/utils/paywallConfig';

// Free-vs-Pro gate for the paid AI routes. Shape of the rules:
// - PAYWALL_ENABLED unset/false: everything allowed, nothing metered
//   (the pre-paywall behavior, so this ships dark).
// - Illuminate: N free uses per user per UTC day; past that, Pro only.
// - Briefing: Pro only.
// - RevenueCat unreachable or not configured: fail open (allow). Locking
//   paying customers out during a RevenueCat blip is worse than a few
//   free requests slipping through, and the per-IP rate limit still caps
//   volume. Logged loudly so a misconfiguration doesn't go unnoticed.

export const USER_ID_HEADER = 'x-lightbulb-user-id';
// Sent by the app when its own RevenueCat SDK reports Pro. Only a hint to
// skip the short negative cache in utils/entitlements.ts - never trusted
// as proof of payment.
export const PRO_HINT_HEADER = 'x-lightbulb-pro-hint';

// RevenueCat anonymous ids look like `$RCAnonymousID:<32 hex>`; web ids
// look like `web:<uuid>`. Anything outside this charset/length is
// rejected and the request falls back to being keyed by IP.
const USER_ID_PATTERN = /^[A-Za-z0-9$:._-]{1,128}$/;

export type PaywallReason = 'daily_limit' | 'pro_feature';

export interface PaywallErrorBody {
  error: string;
  code: 'paywall';
  reason: PaywallReason;
  freeDailyLimit: number;
}

export type AccessDecision =
  | { allowed: true; metered: boolean; userKey: string }
  | { allowed: false; response: Response };

export function getRequestUserId(request: Request): string | null {
  const raw = request.headers.get(USER_ID_HEADER)?.trim();
  return raw && USER_ID_PATTERN.test(raw) ? raw : null;
}

// Clients that predate the paywall send no id - meter those by IP so
// they still get the free tier instead of either unlimited use or a hard
// block. Coarser (shared NATs share a count), but only affects old builds.
function getUserKey(request: Request): { userId: string | null; userKey: string } {
  const userId = getRequestUserId(request);
  return { userId, userKey: userId ? `u:${userId}` : `ip:${getClientIp(request)}` };
}

async function resolveEntitlement(
  request: Request,
  userId: string | null,
  config: PaywallConfig
): Promise<EntitlementStatus> {
  if (!config.revenueCatSecretKey) {
    console.error('PAYWALL_ENABLED is true but REVENUECAT_SECRET_KEY is not set - failing open.');
    return 'unknown';
  }
  if (!userId) return 'free';
  return getEntitlementStatus(userId, config.revenueCatSecretKey, config.entitlementId, {
    skipFreeCache: request.headers.get(PRO_HINT_HEADER) === '1',
  });
}

function paywallResponse(reason: PaywallReason, config: PaywallConfig): Response {
  const body: PaywallErrorBody = {
    error: reason === 'pro_feature'
      ? 'This feature is part of Lightbulb Pro.'
      : config.freeDailyIlluminations === 0
        ? 'AI explanations are part of Lightbulb Pro.'
        : `You've used today's ${config.freeDailyIlluminations} free AI explanations. Upgrade to Lightbulb Pro for unlimited.`,
    code: 'paywall',
    reason,
    freeDailyLimit: config.freeDailyIlluminations,
  };
  return Response.json(body, { status: 402 });
}

export async function checkMeteredAccess(request: Request, quota: DailyQuota): Promise<AccessDecision> {
  const config = getPaywallConfig();
  const { userId, userKey } = getUserKey(request);
  if (!config.enabled) {
    return { allowed: true, metered: false, userKey };
  }

  const used = await quota.getUsage(userKey);
  if (used < config.freeDailyIlluminations) {
    return { allowed: true, metered: true, userKey };
  }

  // Only past the free limit do we pay for a RevenueCat round trip -
  // most requests from most users never reach this line.
  const status = await resolveEntitlement(request, userId, config);
  if (status === 'free') {
    return { allowed: false, response: paywallResponse('daily_limit', config) };
  }
  return { allowed: true, metered: false, userKey };
}

export async function checkProAccess(request: Request): Promise<AccessDecision> {
  const config = getPaywallConfig();
  const { userId, userKey } = getUserKey(request);
  if (!config.enabled) {
    return { allowed: true, metered: false, userKey };
  }
  const status = await resolveEntitlement(request, userId, config);
  if (status === 'free') {
    return { allowed: false, response: paywallResponse('pro_feature', config) };
  }
  return { allowed: true, metered: false, userKey };
}
