import { awardLabel, bookingFor, directionsTo, kindOf, matchesFilter, pickTags, planAhead } from './food';

describe('food headlines', () => {
  it.each([
    ['A Pioneering UWS Chinese Restaurant Shutters After Nearly 50 Years', 'closing'],
    ['Michelin-Starred Shapeshifter Next Will Close After 2027', 'closing'],
    ['Fiore Owners Announce Plans to Open a New Restaurant', 'opening'],
    ['A Culver City Newcomer Serves Nostalgic 1990s Japanese Fare', 'opened'],
    ['Mexican-Style Pizza With a Baked-In Following Lands in Shaw', 'opened'],
    ['Inside Shaw’s Sultry New Spanish-Japanese Spot', 'opened'],
    ['All the New Restaurant Openings to Know in Chicago', 'opened'],
    ['The Best New Restaurants in Philly, November 2026', 'guide'],
    ['14 Best Sushi Spots in Philly', 'guide'],
    ['Where to Eat on Christmas in New York City', 'guide'],
    ['A Lauded NYC Chef Looks to Halal Carts for His New Tasting Menu', 'news'],
    ['This Pizza Comes Close to Perfect', 'news'],
  ])('%s → %s', (title, kind) => {
    expect(kindOf(title)).toBe(kind);
  });
});

describe('the Guide', () => {
  const pick = { name: 'Fiorella', award: 'Bib Gourmand' as const, address: '817 Christian St., Philadelphia, PA', guide: 'https://guide.michelin.com/x' };

  it('marks stars and Bib Gourmands', () => {
    expect(awardLabel('2 Stars')).toBe('★★');
    expect(awardLabel('Bib Gourmand')).toBe('Bib Gourmand');
  });

  it("books through the restaurant's own page, or finds it on OpenTable", () => {
    expect(bookingFor({ ...pick, book: 'https://resy.com/cities/philadelphia-pa/venues/fiorella' }, 'Philadelphia')).toEqual({
      label: 'Book on Resy',
      url: 'https://resy.com/cities/philadelphia-pa/venues/fiorella',
    });
    expect(bookingFor({ ...pick, book: 'https://www.exploretock.com/fiorella' }, 'Philadelphia')?.label).toBe('Book on Tock');
    expect(bookingFor(pick, 'Philadelphia')).toEqual({ label: 'Find on OpenTable', url: 'https://www.opentable.com/s?term=Fiorella%20Philadelphia' });
    expect(bookingFor({ ...pick, price: '$' }, 'Philadelphia')).toBeNull();
  });

  it('gives directions by name and address', () => {
    expect(directionsTo(pick)).toBe('https://maps.apple.com/?q=Fiorella&address=817%20Christian%20St.%2C%20Philadelphia%2C%20PA');
  });
});

describe('what a pick is like', () => {
  const pick = (features: string[], award = '1 Star') => ({ name: 'X', award, address: '', guide: '', features }) as never;
  it('names the feel first, then what it has, leaving out what goes elsewhere', () => {
    expect(pickTags(pick(['lively', 'tasting', 'patio', 'cash', 'wine']))).toEqual(['Lively', 'Patio', 'Wine list']);
  });
  it('notes what to know before going', () => {
    expect(planAhead(pick(['byob']))).toBe('BYOB: bring a bottle');
    expect(planAhead(pick(['patio']))).toBeUndefined();
  });
  it('counts a Bib Gourmand as good value', () => {
    expect(matchesFilter(pick([], 'Bib Gourmand'), 'value')).toBe(true);
    expect(matchesFilter(pick(['patio']), 'value')).toBe(false);
    expect(matchesFilter(pick(['patio']), 'patio')).toBe(true);
  });
});
