import { phonemize } from 'phonemizer';

import { getVoiceTokens } from './voiceTokens';

jest.mock('phonemizer', () => ({ phonemize: jest.fn(async (text: string) => [text.toLowerCase()]) }));

const mockPhonemize = phonemize as jest.Mock;
const spokenParts = () => mockPhonemize.mock.calls.map(call => call[0]);

beforeEach(() => jest.clearAllMocks());

describe('getVoiceTokens', () => {
  it('keeps punctuation, which sets the pauses', async () => {
    expect(await getVoiceTokens('do, mom.')).toEqual([[46, 57, 3, 16, 55, 57, 55, 4]]);
  });

  it('respells eSpeak sounds the way the voice learned them', async () => {
    mockPhonemize.mockResolvedValueOnce(['dʒˈeɪɾɚ']);
    expect(await getVoiceTokens('x')).toEqual([[82, 156, 24, 36, 83, 123]]);
  });

  it('spells out stations and initials, and reads money in order', async () => {
    await getVoiceTokens('WHYY says the U.S. owes $3.5 million to Dr. Bob');
    expect(spokenParts()).toEqual(['W H Y Y says the U S owes 3.5 million dollars to Doctor Bob']);
  });

  it('keeps the s in SEPTA\'s', async () => {
    await getVoiceTokens('SEPTA’s line');
    expect(spokenParts()).toEqual(["Septa's line"]);
  });

  it('joins short sentences and splits long scripts', async () => {
    const long = `${'a'.repeat(120)}.`;
    expect(await getVoiceTokens(`Hi. ${long} ${long}`)).toHaveLength(2);
  });

  it('never sends more sounds than the voice can read at once', async () => {
    const sentences = await getVoiceTokens('mom '.repeat(400));
    expect(sentences?.every(tokens => tokens.length <= 500)).toBe(true);
  });

  it('gives up quietly when pronunciation fails', async () => {
    jest.spyOn(console, 'error').mockImplementationOnce(() => {});
    mockPhonemize.mockRejectedValueOnce(new Error('no'));
    expect(await getVoiceTokens('hello')).toBeUndefined();
  });
});
