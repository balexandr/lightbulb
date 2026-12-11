import { PreferenceBucket } from '@/services/preferencesService';
import { FactLayer, RelevanceLayer, SidesLayer } from '@/types/news';
import { checkMeteredAccess, checkProAccess } from '@/utils/aiAccess';
import { createAiClient } from '@/utils/aiBudget';
import { getClientIp } from '@/utils/clientIp';
import { createDailyQuota } from '@/utils/dailyQuota';
import { RateLimiter } from '@/utils/rateLimiter';
import {
  articleTextLoader,
  cleanString,
  generateFact,
  generateFanView,
  generateRelevance,
  generateSides,
  generateSportsStory,
  IlluminateRequestItem,
  isResponse,
  noEffect,
  normalizeBucket,
  normalizeItem,
  normalizeTeam,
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
  // §19.1 "See It As"/"compare to the generic version": check the shared
  // relevance cache for this exact item/bucket and return whatever's
  // there - never generate on a miss. This is the one request shape in
  // this route that is *structurally* guaranteed to never call Claude:
  // POST forces needFact false whenever this is true (see below), so a
  // caller can't accidentally leave needFact defaulted to true and still
  // trigger a real fact generation while believing this is a pure peek.
  relevanceLookupOnly?: boolean;
  // "Where the sides stand" - Pro only, never metered. Answered with
  // sides: null and sidesLocked: true (not a 402) when the reader isn't
  // Pro, so the rest of the response still arrives.
  needSides?: boolean;
  // A sports story's team: explain it to a fan instead.
  team?: string;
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

  const relevanceLookupOnly = body?.relevanceLookupOnly === true;
  if (!cleanString(body?.item?.title, 1) || !cleanString(body?.item?.source?.name, 1)) {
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
  const bucket = normalizeBucket(body.bucket);
  const team = normalizeTeam(body.team);

  if (!needFact && !needRelevance && !needSides) {
    return Response.json({ error: 'At least one of needFact, needRelevance or needSides must be true.' }, { status: 400 });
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

  const anthropic = createAiClient(apiKey);
  const loadText = articleTextLoader(item);

  let fact: FactLayer | undefined;
  if (needFact) {
    // A sports story asked for alone gets the one-call version.
    const result = team && !needRelevance ? await generateSportsStory(anthropic, item, team) : await generateFact(anthropic, item, loadText);
    if (isResponse(result)) {
      return result;
    }
    fact = result;
  }

  let relevance: RelevanceLayer | null | undefined;
  if (needRelevance) {
    // Whatever's saved, else made from our own summary. Never from one the
    // app sends: this answer is shared with every similar reader, so a
    // stranger could plant text in it.
    const explain = (source?: FactLayer) => {
      const summary = source?.summary;
      if (source?.noEffect && !team && !relevanceLookupOnly) return Promise.resolve(noEffect());
      return team && !relevanceLookupOnly
        ? generateFanView(anthropic, item, summary, team)
        : generateRelevance(anthropic, item, summary, bucket, { lookupOnly: relevanceLookupOnly || !summary });
    };
    let result = await explain(fact);
    if (result === null && !relevanceLookupOnly) {
      const source = await generateFact(anthropic, item, loadText);
      if (isResponse(source)) {
        return source;
      }
      result = await explain(source);
    }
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
