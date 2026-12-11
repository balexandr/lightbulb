import { phonemize } from 'phonemizer';

// Server only. Turns a briefing script into the sound ids the Kokoro voice
// on the phone reads (modules/lightbulb-audio), so the phone needs no
// pronunciation dictionary of its own.

// The symbols English uses, from the model's own tokenizer.json.
const SYMBOL_IDS: Record<string, number> = {
  ';': 1, ':': 2, ',': 3, '.': 4, '!': 5, '?': 6, '—': 9, '…': 10, '"': 11, '(': 12, ')': 13, '“': 14, '”': 15,
  ' ': 16, A: 24, I: 25, O: 31, T: 36, W: 39, Y: 41, a: 43, b: 44, d: 46, e: 47, f: 48, h: 50, i: 51, j: 52,
  k: 53, l: 54, m: 55, n: 56, o: 57, p: 58, s: 61, t: 62, u: 63, v: 64, w: 65, z: 68, 'ɑ': 69, 'ɒ': 71, 'æ': 72,
  'ɔ': 76, 'ð': 81, 'ʤ': 82, 'ə': 83, 'ɛ': 86, 'ɜ': 87, 'ɡ': 92, 'ɪ': 102, 'ŋ': 112, 'θ': 119, 'ɹ': 123,
  'ʃ': 131, 'ʧ': 133, 'ʊ': 135, 'ʌ': 138, 'ʒ': 147, 'ˈ': 156, 'ˌ': 157,
};

// eSpeak spells sounds one way and Kokoro was trained on another. Order
// matters: longer spellings come first.
const RESPELLINGS: [string, string][] = [
  ['aɪ', 'I'], ['aʊ', 'W'], ['eɪ', 'A'], ['oʊ', 'O'], ['ɔɪ', 'Y'],
  ['dʒ', 'ʤ'], ['tʃ', 'ʧ'],
  ['oːɹ', 'ɔɹ'], ['ɚɹ', 'əɹ'], ['ɚ', 'əɹ'], ['ɜːɹ', 'ɜɹ'], ['ɜː', 'ɜɹ'],
  ['ɐ', 'ə'], ['ɾ', 'T'], ['ᵻ', 'ɪ'], ['ʔ', 't'], ['x', 'k'], ['ɬ', 'l'], ['r', 'ɹ'], ['ː', ''],
  // eSpeak runs these two words together.
  ['ɔnðə', 'ɔn ðə'],
];

const MAX_SCRIPT_LENGTH = 4000;
// The model reads at most 510 sounds at a time, but keeps its pace best on
// a sentence or two.
const MAX_TOKENS = 500;
const COMFORTABLE_LENGTH = 100;

const ABBREVIATIONS: [RegExp, string][] = [
  [/\bMr\./g, 'Mister'], [/\bMrs\./g, 'Missus'], [/\bMs\./g, 'Miz'], [/\bDr\./g, 'Doctor'],
  [/\bGov\./g, 'Governor'], [/\bSen\./g, 'Senator'], [/\bRep\./g, 'Representative'], [/\bSt\./g, 'Saint'],
  [/\bvs\./g, 'versus'],
];

function readable(script: string): string {
  let text = script.slice(0, MAX_SCRIPT_LENGTH).replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
  for (const [pattern, word] of ABBREVIATIONS) {
    text = text.replace(pattern, word);
  }
  return text
    // "U.S." and "a.m." are letters, not sentence ends.
    .replace(/\b(?:[A-Za-z]\.){2,}/g, letters => letters.replace(/\./g, ' ').trim())
    // Station names are spelled out: WHYY, KQED.
    .replace(/\b[WK][A-Z]{2,3}\b/g, letters => letters.split('').join(' '))
    // eSpeak drops the ending of "SEPTA's" but not "Septa's".
    .replace(/\b([A-Z])([A-Z]{3,})(?='s\b)/g, (_, first, rest) => first + rest.toLowerCase())
    .replace(/\$(\d[\d,]*(?:\.\d+)?)(\s(?:thousand|million|billion|trillion))?/g, '$1$2 dollars')
    .replace(/\s?[–—]\s?|\s-\s/g, '—');
}

function splitForReading(text: string): string[] {
  const sentences = text.match(/.+?(?:[.!?…]+["”)]*(?=\s|$)|$)/g) ?? [];
  const groups: string[] = [];
  for (const sentence of sentences.map(part => part.trim()).filter(Boolean)) {
    const last = groups.length - 1;
    if (last >= 0 && groups[last].length < COMFORTABLE_LENGTH) {
      groups[last] += ` ${sentence}`;
    } else {
      groups.push(sentence);
    }
  }
  return groups;
}

async function tokensFor(sentence: string): Promise<number[]> {
  // eSpeak drops punctuation, which is what tells the voice where to pause.
  const parts = sentence.split(/([;:,.!?…"“”()]+(?=\s|$)|(?<=\s|^)["“(]+|—)/).filter(Boolean);
  let sounds = '';
  for (const part of parts) {
    if (/^[;:,.!?…"“”()—]+$/.test(part)) {
      sounds += part;
    } else if (part.trim()) {
      const spoken = (await phonemize(part.trim(), 'en-us')).join(' ').trim();
      sounds += `${/^\s/.test(part) ? ' ' : ''}${spoken}${/\s$/.test(part) ? ' ' : ''}`;
    } else {
      sounds += ' ';
    }
  }
  for (const [from, to] of RESPELLINGS) {
    sounds = sounds.replaceAll(from, to);
  }
  return Array.from(sounds)
    .map(symbol => SYMBOL_IDS[symbol])
    .filter(id => id !== undefined);
}

// Undefined when anything goes wrong: the phone then uses Apple's voice.
export async function getVoiceTokens(script: string): Promise<number[][] | undefined> {
  try {
    const sentences: number[][] = [];
    for (const sentence of splitForReading(readable(script))) {
      const tokens = await tokensFor(sentence);
      for (let start = 0; start < tokens.length; start += MAX_TOKENS) {
        sentences.push(tokens.slice(start, start + MAX_TOKENS));
      }
    }
    return sentences.length > 0 ? sentences : undefined;
  } catch (error) {
    console.error('Could not prepare the briefing voice:', error);
    return undefined;
  }
}
