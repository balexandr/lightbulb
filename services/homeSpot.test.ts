import * as Location from 'expo-location';

import { homeSpot } from './homeSpot';

jest.mock('expo-location', () => ({ geocodeAsync: jest.fn() }));
const geocode = Location.geocodeAsync as jest.Mock;

describe('homeSpot.find', () => {
  it('finds a neighborhood in the city', async () => {
    geocode.mockResolvedValue([{ latitude: 39.9713, longitude: -75.1346 }]);
    await expect(homeSpot.find(' Fishtown ', 'philadelphia', 'Philadelphia')).resolves.toEqual({ status: 'found', spot: { name: 'Fishtown', region: 'philadelphia', lat: 39.9713, lng: -75.1346 } });
    expect(geocode).toHaveBeenCalledWith('Fishtown, Philadelphia');
  });

  it("won't take a place of the same name in another state", async () => {
    geocode.mockResolvedValue([{ latitude: 41.18, longitude: -76.53 }]);
    await expect(homeSpot.find('Fishtown', 'philadelphia', 'Philadelphia')).resolves.toEqual({ status: 'not-found' });
  });

  it('says when it cannot look it up', async () => {
    geocode.mockRejectedValue(new Error('offline'));
    await expect(homeSpot.find('Fishtown', 'philadelphia', 'Philadelphia')).resolves.toEqual({ status: 'unavailable' });
  });
});

describe('homeSpot.set', () => {
  it('saves, tells listeners, and clears', async () => {
    const listener = jest.fn();
    const stop = homeSpot.subscribe(listener);
    const spot = { name: 'Fishtown', region: 'philadelphia' as const, lat: 39.97, lng: -75.13 };
    await homeSpot.set(spot);
    await expect(homeSpot.get()).resolves.toEqual(spot);
    await homeSpot.set(null);
    await expect(homeSpot.get()).resolves.toBeNull();
    expect(listener.mock.calls).toEqual([[spot], [null]]);
    stop();
  });
});
