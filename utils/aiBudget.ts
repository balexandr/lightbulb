import Anthropic from '@anthropic-ai/sdk';

import { createDailyQuota } from '@/utils/dailyQuota';

// Server-only. A hard stop on the day's AI bill, across every reader and
// route: past this many Claude calls in a UTC day, the rest fail instead
// of costing money. Override with AI_DAILY_CALL_LIMIT.
const DEFAULT_DAILY_CALLS = 1000;

const shared = createDailyQuota();
// Counted here too, so a Redis outage (which counts nothing) still stops.
const local = { day: '', calls: 0 };

function dailyLimit(): number {
  const limit = Number(process.env.AI_DAILY_CALL_LIMIT);
  return Number.isInteger(limit) && limit > 0 ? limit : DEFAULT_DAILY_CALLS;
}

async function spendOneCall(): Promise<void> {
  const day = new Date().toISOString().slice(0, 10);
  if (local.day !== day) {
    local.day = day;
    local.calls = 0;
  }
  local.calls += 1;
  const used = Math.max(local.calls, await shared.increment('ai-calls'));
  if (used > dailyLimit()) {
    console.error(`Daily AI limit reached (${dailyLimit()} calls). Refusing until tomorrow, UTC.`);
    throw new Error('Daily AI limit reached.');
  }
}

// Every route's Claude client comes from here, so no call goes uncounted.
export function createAiClient(apiKey: string): Anthropic {
  // The SDK would retry a failed call on its own, uncounted.
  const client = new Anthropic({ apiKey, maxRetries: 1 });
  const parse = async (...args: Parameters<typeof client.messages.parse>) => {
    await spendOneCall();
    return client.messages.parse(...args);
  };
  return { messages: { parse } } as unknown as Anthropic;
}
