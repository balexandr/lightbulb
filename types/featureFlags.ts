// Server-driven feature flags, fetched from /api/flags (see app/api/flags+api.ts)
// and cached client-side by featureFlagsService. Keep this shape in sync
// between the API route and the client - both import it from here.
export interface FeatureFlags {
  // Gated on two independent env vars server-side, not just this one
  // toggle - see app/api/flags+api.ts and docs/TECHNICAL_GUIDE.md §12.1
  // before ever setting FEATURE_REDDIT_ENABLED=true in production.
  redditEnabled: boolean;
  // Free tier + Lightbulb Pro (see utils/aiAccess.ts). The server enforces
  // the real limits; the client only uses these to show the right UI.
  paywallEnabled: boolean;
  freeDailyIlluminations: number;
  // The server can send morning alerts (it has somewhere to keep them and
  // the secret that sends them). Off, the app doesn't offer them.
  alertsEnabled: boolean;
}

// Used both as the server's per-flag default (when its env var is unset)
// and as the client's fallback when /api/flags can't be reached at all.
export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  redditEnabled: false,
  paywallEnabled: false,
  freeDailyIlluminations: 3,
  alertsEnabled: false,
};
