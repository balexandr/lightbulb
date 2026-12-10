import { CITY_REGIONS } from '@/constants/newsConfig';

import { citiesInTheMorning, editionDate, localTime } from './regionTime';

describe('regionTime', () => {
  it('knows the time in every city the app offers', () => {
    for (const region of CITY_REGIONS) expect(localTime(region, new Date())).not.toBeNull();
    expect(localTime('midwest', new Date())).toBeNull();
  });

  it('follows daylight saving, except in Phoenix', () => {
    expect(localTime('chicago', new Date('2026-12-09T14:00:00Z'))).toEqual({ hour: 8, date: '2026-12-09' });
    expect(localTime('chicago', new Date('2026-07-09T13:00:00Z'))).toEqual({ hour: 8, date: '2026-07-09' });
    expect(localTime('phoenix', new Date('2026-12-09T15:00:00Z'))?.hour).toBe(8);
    expect(localTime('phoenix', new Date('2026-07-09T15:00:00Z'))?.hour).toBe(8);
  });

  it('handles midnight and the date line', () => {
    expect(localTime('miami', new Date('2026-12-09T05:00:00Z'))).toEqual({ hour: 0, date: '2026-12-09' });
    expect(localTime('miami', new Date('2026-12-09T04:00:00Z'))).toEqual({ hour: 23, date: '2026-12-08' });
  });

  it('picks only cities where it is morning', () => {
    const east = citiesInTheMorning(new Date('2026-12-09T12:17:00Z')).map(c => c.region);
    expect(east).toContain('miami');
    expect(east).not.toContain('chicago');
    expect(citiesInTheMorning(new Date('2026-12-09T22:17:00Z'))).toEqual([]);
  });

  it('every city comes up in the hours the scheduler runs, all year', () => {
    for (const day of ['2026-01-15', '2026-07-15']) {
      const seen = new Set<string>();
      for (let hour = 11; hour <= 18; hour++) citiesInTheMorning(new Date(`${day}T${hour}:17:00Z`)).forEach(c => seen.add(c.region));
      expect([...seen].sort()).toEqual([...CITY_REGIONS].sort());
    }
  });
});

describe('editionDate', () => {
  it('turns over at 5am local, not midnight', () => {
    expect(editionDate('phoenix', new Date('2026-12-10T11:30:00Z'))).toBe('2026-12-09'); // 4:30am
    expect(editionDate('phoenix', new Date('2026-12-10T12:30:00Z'))).toBe('2026-12-10'); // 5:30am
    expect(editionDate('midwest', new Date('2026-12-10T12:30:00Z'))).toBe('2026-12-10');
  });
});
