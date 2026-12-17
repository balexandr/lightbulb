import { Game, GAMES } from '@/constants/games';
import { QuillResult } from '@/services/quillResult';

// The games turn over at midnight Eastern, so the page does too.
export const easternDay = (now: Date) => now.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

const DAY_MS = 24 * 60 * 60 * 1000;

// Days since a fixed start, by the Eastern calendar.
function dayNumber(now: Date): number {
  const [year, month, day] = easternDay(now).split('-').map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / DAY_MS);
}

// A different game each day, every one in turn.
export function puzzleOfTheDay(now: Date = new Date(), games: Game[] = GAMES): Game {
  return games[dayNumber(now) % games.length];
}

// Quill is 5×5, and 6×6 on Saturdays.
export function crosswordSize(now: Date = new Date()): string {
  const weekday = new Date(`${easternDay(now)}T12:00:00Z`).getUTCDay();
  return weekday === 6 ? '6×6' : '5×5';
}

// Where the reader stands with today's Quill: finished it (with the grid to
// share), on a streak that today's would keep going, or neither.
export type QuillStanding = { kind: 'done'; result: QuillResult } | { kind: 'streak'; days: number } | { kind: 'none' };

export function quillStanding(result: QuillResult | null, now: Date = new Date()): QuillStanding {
  if (!result) return { kind: 'none' };
  const today = easternDay(now);
  if (result.date === today) return { kind: 'done', result };
  const yesterday = easternDay(new Date(Date.parse(`${today}T12:00:00Z`) - DAY_MS));
  return result.date === yesterday && result.streak > 0 ? { kind: 'streak', days: result.streak } : { kind: 'none' };
}
