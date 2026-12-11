import { CITY_REGIONS, RSS_FEEDS } from './newsConfig';
import { SPORTS_FEEDS, sportsFeedsFor, teamsFor } from './sports';
import { hasTeamColors } from './teamColors';

it('gives every city a team, each covered by something', () => {
  for (const city of CITY_REGIONS) {
    const teams = teamsFor(city);
    expect(teams.length).toBeGreaterThan(0);
    const general = sportsFeedsFor(city).some(feed => !feed.team);
    for (const team of teams) expect(general || team.feeds.length > 0).toBe(true);
    const names = teams.map(team => team.name);
    expect(new Set(names).size).toBe(names.length);
  }
});

it('names every feed once, since stories are saved and looked up by it', () => {
  const names = [...SPORTS_FEEDS, ...RSS_FEEDS].map(feed => feed.name);
  expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
});

it('turns off one team without its neighbor in the same sport', () => {
  expect(teamsFor('new-york', ['Jets']).map(team => team.name)).toContain('Giants');
  expect(sportsFeedsFor('new-york', ['Jets']).map(feed => feed.team)).not.toContain('Jets');
});

it('knows LA hockey from other Kings', () => {
  const kings = teamsFor('los-angeles').find(team => team.name === 'Kings')!.keywords;
  expect(kings.test('Kings beat Sharks')).toBe(true);
  expect(kings.test('Lakers lose to Sacramento Kings')).toBe(false);
});

it('has colors for every team', () => {
  const plain = CITY_REGIONS.flatMap(city => teamsFor(city)).filter(team => !hasTeamColors(team));
  expect(plain.map(team => team.name)).toEqual([]);
});
