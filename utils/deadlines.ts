import { Deadline } from '@/types/news';
import { findInventedDates } from '@/utils/yearGuard';

const MAX_DAYS_AHEAD = 400;
const MAX_ACTION_LENGTH = 120;

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// A deadline as a date on the phone's own calendar, not UTC - otherwise
// December 15 would show as the 14th in the evening.
export function parseDay(date: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return null;
  const day = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return day.getMonth() === Number(m[2]) - 1 && day.getDate() === Number(m[3]) ? day : null;
}

export function daysUntil(date: string, now: Date = new Date()): number | null {
  const day = parseDay(date);
  if (!day) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((day.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
}

// Keeps a deadline the model found only if the story really gives that
// date (a wrong one is worse than none) and it's still to come.
export function checkDeadline(found: Deadline | null | undefined, story: string, now: Date = new Date()): Deadline | null {
  if (!found) return null;
  const day = parseDay(found.date);
  const days = daysUntil(found.date, now);
  const action = found.action.trim();
  if (!day || days === null || days < 0 || days > MAX_DAYS_AHEAD || !action || action.length > MAX_ACTION_LENGTH) return null;
  if (findInventedDates(`${MONTH_NAMES[day.getMonth()]} ${day.getDate()}`, story, now).length > 0) return null;
  return { date: found.date, action };
}

// "Today", "Tomorrow", "Tue, Dec 15", or with the year when it's not this one.
export function formatDeadline(date: string, now: Date = new Date()): string {
  const day = parseDay(date);
  const days = daysUntil(date, now);
  if (!day || days === null) return '';
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return day.toLocaleDateString('en-US', {
    ...(days < 14 ? { weekday: 'short' } : {}),
    month: 'short',
    day: 'numeric',
    ...(day.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  });
}

const REMINDER_HOUR = 9;

// 9 a.m. the day before, or the morning of if that's passed. Null when
// it's too late to remind.
export function reminderTime(date: string, now: Date = new Date()): Date | null {
  const day = parseDay(date);
  if (!day) return null;
  for (const daysBefore of [1, 0]) {
    const at = new Date(day.getFullYear(), day.getMonth(), day.getDate() - daysBefore, REMINDER_HOUR);
    if (at.getTime() > now.getTime()) return at;
  }
  return null;
}
