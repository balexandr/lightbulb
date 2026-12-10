const PUSH_URL = 'https://exp.host/--/api/v2/push/send';
// Expo's own limit per request.
const BATCH = 100;

export interface PushMessage {
  title: string;
  body: string;
  data?: Record<string, string>;
}

// Sends one message to many phones through Expo's push service. Reports
// how many it accepted, and which phones are gone for good.
export async function sendPush(tokens: string[], message: PushMessage): Promise<{ sent: number; gone: string[] }> {
  let sent = 0;
  const gone: string[] = [];
  for (let i = 0; i < tokens.length; i += BATCH) {
    const batch = tokens.slice(i, i + BATCH);
    try {
      const response = await fetch(PUSH_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(batch.map(to => ({ to, ...message, channelId: 'daily-digest' }))),
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) throw new Error(`Expo push returned ${response.status}`);
      const { data } = (await response.json()) as { data?: { status: string; details?: { error?: string } }[] };
      batch.forEach((token, n) => {
        const ticket = data?.[n];
        if (ticket?.status === 'ok') sent += 1;
        else if (ticket?.details?.error === 'DeviceNotRegistered') gone.push(token);
      });
    } catch (error) {
      // Never retried: some of the batch may have gone out, and a missed
      // alert beats a doubled one.
      console.error('Push batch failed:', error);
    }
  }
  return { sent, gone };
}
