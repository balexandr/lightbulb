import { createAiClient } from './aiBudget';

const mockParse = jest.fn();
jest.mock('@anthropic-ai/sdk', () => ({ __esModule: true, default: jest.fn().mockImplementation(() => ({ messages: { parse: mockParse } })) }));
jest.mock('@upstash/redis', () => ({ Redis: jest.fn() }));

it('stops calling Claude past the daily limit, and starts again the next day', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.useFakeTimers({ now: new Date('2026-12-10T12:00:00Z') });
  process.env.AI_DAILY_CALL_LIMIT = '2';
  mockParse.mockResolvedValue('ok');
  const client = createAiClient('key');
  const ask = () => client.messages.parse({} as any);
  await ask();
  await ask();
  await expect(ask()).rejects.toThrow('Daily AI limit');
  // A second client shares the same count.
  await expect(createAiClient('key').messages.parse({} as any)).rejects.toThrow();
  expect(mockParse).toHaveBeenCalledTimes(2);

  jest.setSystemTime(new Date('2026-12-11T12:00:00Z'));
  expect(await ask()).toBe('ok');
  delete process.env.AI_DAILY_CALL_LIMIT;
  jest.useRealTimers();
});
