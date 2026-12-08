// Thrown by the AI client services when the server answers 402 with
// `code: 'paywall'` (see utils/aiAccess.ts). Callers show the paywall
// instead of an error or a placeholder explanation.

export type PaywallReason = 'daily_limit' | 'pro_feature';

export class PaywallError extends Error {
  constructor(
    message: string,
    readonly reason: PaywallReason,
    readonly freeDailyLimit: number | null
  ) {
    super(message);
    this.name = 'PaywallError';
  }
}

export function isPaywallError(error: unknown): error is PaywallError {
  return error instanceof PaywallError;
}

// Returns a PaywallError if this response is a paywall 402, else null.
// Reads the body from a clone so callers can still read the original.
export async function paywallErrorFrom(response: Response): Promise<PaywallError | null> {
  if (response.status !== 402) return null;
  const body = await response.clone().json().catch(() => null);
  if (body?.code !== 'paywall') return null;
  const reason: PaywallReason = body.reason === 'pro_feature' ? 'pro_feature' : 'daily_limit';
  const limit = typeof body.freeDailyLimit === 'number' ? body.freeDailyLimit : null;
  return new PaywallError(body.error ?? 'Upgrade to Lightbulb Pro to continue.', reason, limit);
}
