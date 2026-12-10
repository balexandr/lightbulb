export interface TextRun {
  text: string;
  highlighted: boolean;
}

// Splits `key` (which starts at `keyStart` in `text`) so spaces where the
// phone wrapped to a new line aren't highlighted - iOS paints those as a
// blank yellow stub. `lines` is the text of each line, from onTextLayout.
export function splitAtLineBreaks(text: string, key: string, keyStart: number, lines: string[]): TextRun[] {
  const breaks = new Set<number>();
  let cursor = 0;
  for (const line of lines) {
    const words = line.trim();
    const at = words ? text.indexOf(words, cursor) : -1;
    // A shortened last line ("...") won't be found.
    if (at === -1) break;
    cursor = at + words.length;
    for (let i = cursor; i < text.length && /\s/.test(text[i]); i++) breaks.add(i);
  }

  const runs: TextRun[] = [];
  for (let i = 0; i < key.length; i++) {
    const highlighted = !breaks.has(keyStart + i);
    const last = runs[runs.length - 1];
    if (last?.highlighted === highlighted) last.text += key[i];
    else runs.push({ text: key[i], highlighted });
  }
  return runs;
}
