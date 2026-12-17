import { GAMES } from '@/constants/games';

import { crosswordSize, puzzleOfTheDay, quillStanding } from './games';

describe('quillStanding', () => {
  const now = new Date('2026-12-16T17:00:00Z');
  const result = (date: string) => ({ date, text: 'grid', streak: 4, best: 7 });
  it('knows when today is done, a streak is waiting, or neither', () => {
    expect(quillStanding(result('2026-12-16'), now)).toEqual({ kind: 'done', result: result('2026-12-16') });
    expect(quillStanding(result('2026-12-15'), now)).toEqual({ kind: 'streak', days: 4 });
    expect(quillStanding(result('2026-12-13'), now)).toEqual({ kind: 'none' });
    expect(quillStanding(null, now)).toEqual({ kind: 'none' });
  });
});

describe('games', () => {
  it('picks a different game each day, every one in turn', () => {
    const days = Array.from({ length: GAMES.length }, (_, i) => puzzleOfTheDay(new Date(Date.UTC(2026, 11, 16 + i, 17))));
    expect(new Set(days.map(game => game.id)).size).toBe(GAMES.length);
    expect(days.some(game => game.id === 'quill')).toBe(false);
  });

  it('turns over at midnight Eastern, not UTC', () => {
    // 11 PM in New York is already the next day in UTC.
    const lateEvening = new Date('2026-12-16T23:30:00-05:00');
    const sameMorning = new Date('2026-12-16T08:00:00-05:00');
    expect(puzzleOfTheDay(lateEvening).id).toBe(puzzleOfTheDay(sameMorning).id);
  });

  it('makes Saturday’s crossword the big one', () => {
    expect(crosswordSize(new Date('2026-12-19T12:00:00-05:00'))).toBe('6×6');
    expect(crosswordSize(new Date('2026-12-16T12:00:00-05:00'))).toBe('5×5');
  });
});
