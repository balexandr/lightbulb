import { byDistance, formatMiles, milesBetween, walkOrMiles } from './distance';

const cityHall = { lat: 39.9524, lng: -75.1636 };

describe('milesBetween', () => {
  it('measures City Hall to the Art Museum at about a mile', () => {
    expect(milesBetween(cityHall, { lat: 39.9656, lng: -75.181 })).toBeCloseTo(1.3, 0);
  });
  it('is zero to itself', () => {
    expect(milesBetween(cityHall, cityHall)).toBe(0);
  });
});

describe('formatMiles', () => {
  it('rounds', () => {
    expect(formatMiles(0.02)).toBe('0.1 mi');
    expect(formatMiles(4.24)).toBe('4.2 mi');
    expect(formatMiles(18.4)).toBe('18 mi');
  });
});

describe('byDistance', () => {
  it('puts the nearest first and places with no location last, in order', () => {
    const far = { name: 'far', lat: 40.1, lng: -75.1 };
    const near = { name: 'near', lat: 39.953, lng: -75.164 };
    const none1 = { name: 'none1' };
    const none2 = { name: 'none2' };
    expect(byDistance<{ name: string; lat?: number; lng?: number }>([none1, far, none2, near], cityHall).map(x => x.name)).toEqual(['near', 'far', 'none1', 'none2']);
  });
});

it('gives a walk in minutes when close, miles when not', () => {
  expect(walkOrMiles(0.02)).toBe('1 min walk');
  expect(walkOrMiles(0.5)).toBe('13 min walk');
  expect(walkOrMiles(3.2)).toBe('3.2 mi');
});
