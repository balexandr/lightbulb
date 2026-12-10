import Anthropic from '@anthropic-ai/sdk';

import { PreferenceBucket } from '@/services/preferencesService';
import { FactLayer, RelevanceLayer, SidesLayer } from '@/types/news';
import { checkMeteredAccess, checkProAccess } from '@/utils/aiAccess';
import { getClientIp } from '@/utils/clientIp';
import { createDailyQuota } from '@/utils/dailyQuota';
import { RateLimiter } from '@/utils/rateLimiter';
import {
  articleTextLoader,
  generateFact,
  generateRelevance,
  generateSides,
  IlluminateRequestItem,
  isResponse,
  normalizeItem,
} from '@/utils/storyExplainer';

// This route spends real money per call and has no auth - rate-limit by IP
// so a single client can't run up the Anthropic bill. Fixed per-instance;
// see utils/rateLimiter.ts for the tradeoff if this ever runs multi-instance.
const RATE_LIMIT_MAX_REQUESTS = 20;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const rateLimiter = new RateLimiter(RATE_LIMIT_MAX_REQUESTS, RATE_LIMIT_WINDOW_MS);

// Free-tier meter (see utils/aiAccess.ts) - inert unless PAYWALL_ENABLED.
const dailyQuota = createDailyQuota();

interface IlluminateRequestBody {
  item: IlluminateRequestItem;
  bucket?: PreferenceBucket;
  needFact?: boolean;
  needRelevance?: boolean;
  // Required when needRelevance is true and needFact is false, so the
  // relevance call has fact context without re-deriving facts itself (§15.5).
  factSummary?: string;
  // §19.1 "See It As"/"compare to the generic version": check the shared
  // relevance cache for this exact item/bucket and return whatever's
  // there - never generate on a miss. This is the one request shape in
  // this route that is *structurally* guaranteed to never call Claude:
  // POST forces needFact false whenever this is true (see below), so a
  // caller can't accidentally leave needFact defaulted to true and still
  // trigger a real fact generation while believing this is a pure peek.
  // factSummary isn't needed for this mode - a lookup never builds a
  // prompt.
  relevanceLookupOnly?: boolean;
  // "Where the sides stand" - Pro only, never metered. Answered with
  // sides: null and sidesLocked: true (not a 402) when the reader isn't
  // Pro, so the rest of the response still arrives.
  needSides?: boolean;
}

export async function POST(request: Request): Promise<Response> {
  const rateLimit = rateLimiter.check(getClientIp(request));
  if (rateLimit.limited) {
    return Response.json(
      { error: 'Too many requests. Please try again shortly.' },
      { status: 429, headers: { 'Retry-After': String(rateLimit.retryAfterSeconds) } }
    );
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return Response.json({ error: 'AI explanations are not configured on this server.' }, { status: 503 });
  }

  let body: IlluminateRequestBody;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const { factSummary, relevanceLookupOnly = false } = body;
  if (!body.item?.title || !body.item?.source?.name) {
    return Response.json({ error: 'item.title and item.source.name are required.' }, { status: 400 });
  }
  const item = normalizeItem(body.item);

  // A lookup never generates, so it never needs a fact generated for it
  // either - forced false regardless of what the caller passed, so this
  // mode's "never calls Claude" guarantee doesn't depend on every caller
  // remembering to also pass needFact: false.
  const needFact = relevanceLookupOnly ? false : body.needFact ?? true;
  const needRelevance = body.needRelevance ?? true;
  const needSides = relevanceLookupOnly ? false : body.needSides === true;
  const bucket: PreferenceBucket = body.bucket ?? { age: 'unspecified', stance: 'unspecified', region: 'unspecified', gender: 'unspecified' };

  if (!needFact && !needRelevance && !needSides) {
    return Response.json({ error: 'At least one of needFact, needRelevance or needSides must be true.' }, { status: 400 });
  }
  // A lookup never generates, so it never needs a summary to build a
  // prompt from - this requirement only applies to the normal generation path.
  if (needRelevance && !needFact && !factSummary && !relevanceLookupOnly) {
    return Response.json(
      { error: 'factSummary is required when requesting relevance without also requesting fact.' },
      { status: 400 }
    );
  }

  // A lookup is structurally free (never calls Claude), so it's never
  // metered or paywalled - the lens-compare UI keeps working for everyone.
  // Sides alone is a Pro feature, not a metered Illuminate - a request for
  // only sides never touches the free-tier count.
  const needsMetering = !relevanceLookupOnly && (needFact || needRelevance);
  let meteredUserKey: string | null = null;
  if (needsMetering) {
    const access = await checkMeteredAccess(request, dailyQuota);
    if (!access.allowed) {
      return access.response;
    }
    if (access.metered) {
      meteredUserKey = access.userKey;
    }
  }

  const anthropic = new Anthropic({ apiKey });
  const loadText = articleTextLoader(item);

  let fact: FactLayer | undefined;
  if (needFact) {
    const result = await generateFact(anthropic, item, loadText);
    if (isResponse(result)) {
      return result;
    }
    fact = result;
  }

  let relevance: RelevanceLayer | null | undefined;
  if (needRelevance) {
    // Prefer the summary we just generated (this request) over the
    // client-supplied one, so the relevance framing never drifts from
    // stale cached facts when both are being (re)generated together.
    const summaryForContext = fact?.summary ?? factSummary;
    const result = await generateRelevance(anthropic, item, summaryForContext, bucket, { lookupOnly: relevanceLookupOnly });
    if (isResponse(result)) {
      return result;
    }
    relevance = result;
  }

  let sides: SidesLayer['sides'] | null | undefined;
  let sidesLocked: true | undefined;
  if (needSides) {
    const access = await checkProAccess(request);
    if (access.allowed) {
      const result = await generateSides(anthropic, item, loadText);
      // Sides are an extra - a failure here shouldn't sink the fact and
      // relevance the reader actually asked for.
      sides = isResponse(result) ? null : result.sides;
    } else {
      sides = null;
      sidesLocked = true;
    }
  }

  // Counted only after a successful response, so a Claude failure never
  // costs a free user one of their daily uses.
  if (meteredUserKey) {
    await dailyQuota.increment(meteredUserKey);
  }

  return Response.json({ fact, relevance, ...(needSides ? { sides, ...(sidesLocked ? { sidesLocked } : {}) } : {}) });
}
