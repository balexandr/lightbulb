// Finds the bit of a sentence worth a highlighter stroke: the date or
// amount a reader has to act on, else who it's about ("If you rent...").
const MONTH = '(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan\\.?|Feb\\.?|Aug\\.?|Sept\\.?|Oct\\.?|Nov\\.?|Dec\\.?)';
const PATTERNS = [
  new RegExp(`\\b(?:by|before|until|starting|beginning|on|in|through) ${MONTH}(?: \\d{1,2}\\b)?(?:,? \\d{4})?`),
  new RegExp(`\\b${MONTH} \\d{1,2}\\b(?:, \\d{4})?`),
  /\$\d[\d,]*(?:\.\d+)?(?: (?:million|billion|trillion))?/,
  /\b\d+(?:\.\d+)?(?:%| percent)/,
  /^If you(?:'re|’re|'ve|’ve)? [^,.]{3,70}(?=,)/,
];

export interface PhraseSplit {
  before: string;
  key: string;
  after: string;
}

export function splitKeyPhrase(text: string): PhraseSplit {
  for (const pattern of PATTERNS) {
    const match = pattern.exec(text);
    if (match) {
      return { before: text.slice(0, match.index), key: match[0], after: text.slice(match.index + match[0].length) };
    }
  }
  return { before: text, key: '', after: '' };
}

// The opening sentence, unless it's too short to say anything alone.
// Stops only after a lowercase letter, digit, or % so "U.S. Senate" or
// "Dec. 15" aren't taken for an ending.
export function firstSentence(text: string): string {
  const match = /^.{40,}?[a-z]{3,}[.!?](?=\s+[A-Z])|^.{40,}?\d%?[.!?](?=\s+[A-Z])/.exec(text.trim());
  return match ? match[0] : text.trim();
}
