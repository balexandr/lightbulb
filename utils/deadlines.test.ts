import { checkDeadline, formatDeadline, reminderTime } from './deadlines';

const now = new Date(2026, 11, 9, 12);
const story = 'Open enrollment on Pennie ends December 15, 2026 for January coverage.';
const action = 'Enroll in a Pennie plan';

describe('checkDeadline', () => {
  it('keeps a date the story gives', () => {
    expect(checkDeadline({ date: '2026-12-15', action }, story, now)).toEqual({ date: '2026-12-15', action });
  });

  it.each(['2026-12-16', '2025-12-15', '2028-12-15', '2026-02-31', 'soon'])('drops %s', date => {
    expect(checkDeadline({ date, action }, story, now)).toBeNull();
  });

  it('drops a missing deadline or action', () => {
    expect(checkDeadline(null, story, now)).toBeNull();
    expect(checkDeadline(undefined, story, now)).toBeNull();
    expect(checkDeadline({ date: '2026-12-15', action: ' ' }, story, now)).toBeNull();
  });
});

it('formats dates', () => {
  expect(formatDeadline('2026-12-09', now)).toBe('Today');
  expect(formatDeadline('2026-12-10', now)).toBe('Tomorrow');
  expect(formatDeadline('2026-12-15', now)).toBe('Tue, Dec 15');
  expect(formatDeadline('2027-01-15', now)).toBe('Jan 15, 2027');
});

describe('reminderTime', () => {
  it('is 9 a.m. the day before', () => {
    expect(reminderTime('2026-12-15', now)).toEqual(new Date(2026, 11, 14, 9));
  });
  it('is the morning of when the day before has passed', () => {
    expect(reminderTime('2026-12-10', now)).toEqual(new Date(2026, 11, 10, 9));
  });
  it('is null when it is too late', () => {
    expect(reminderTime('2026-12-09', now)).toBeNull();
  });
});
