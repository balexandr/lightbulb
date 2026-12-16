import { findNeighborhood, names, nextDoor, suggestNeighborhoods } from './neighborhoods';

describe('neighborhoods', () => {
  it('suggests as the reader types, names that start with it', () => {
    const found = suggestNeighborhoods('philadelphia', 'fish').map(place => place.name);
    expect(found).toEqual(expect.arrayContaining(['Fishtown', 'Fishers']));
    expect(suggestNeighborhoods('philadelphia', 'liberties').map(place => place.name)).toContain('Northern Liberties');
    expect(suggestNeighborhoods('philadelphia', '')).toEqual([]);
  });

  it('finds one typed in full, whatever the case', () => {
    expect(findNeighborhood('philadelphia', '  fishtown ')).toMatchObject({ name: 'Fishtown' });
    expect(findNeighborhood('philadelphia', 'Atlantis')).toBeUndefined();
  });

  it('knows the neighborhoods next door', () => {
    const fishtown = findNeighborhood('philadelphia', 'Fishtown')!;
    const around = nextDoor('philadelphia', fishtown).map(place => place.name);
    expect(around).not.toContain('Fishtown');
    expect(around.length).toBeGreaterThan(0);
    expect(around).not.toContain('Germantown');
  });

  it('matches the name as a proper noun only', () => {
    expect(names('A new bakery opens in Fishtown', 'Fishtown')).toBe(true);
    expect(names("Fishtown's new bakery", 'Fishtown')).toBe(true);
    expect(names('Poplar trees line the street', 'Poplar')).toBe(true);
    expect(names('the poplar trees', 'Poplar')).toBe(false);
    expect(names('Fishtowner opens', 'Fishtown')).toBe(false);
    expect(names(undefined, 'Fishtown')).toBe(false);
  });
});
