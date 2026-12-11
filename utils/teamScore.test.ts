import { Sport, Team, teamsFor } from '@/constants/sports';
import { Game } from '@/types/scores';
import { liveScores, nationalGames, teamScores } from '@/utils/teamScore';

const game = (sport: Sport, home: string, away: string, over: Partial<Game> = {}): Game => ({
  sport, home, away, homeShort: home.split(' ').pop()!, awayShort: away.split(' ').pop()!, homeScore: 24, awayScore: 17, live: true, detail: '4th', ...over,
});
const find = (region: Parameters<typeof teamsFor>[0], name: string): Team => teamsFor(region).find(t => t.name === name)!;

const teamScore = (team: Team, games: Game[]) => teamScores(team, games)[0] ?? null;

describe('teamScores', () => {
  it("puts the reader's team first, home or away", () => {
    expect(teamScore(find('philadelphia', 'Eagles'), [game('football', 'Philadelphia Eagles', 'Indianapolis Colts')])).toEqual({ ours: 24, theirs: 17, opponent: 'Colts', atHome: true, live: true, detail: '4th' });
    expect(teamScore(find('philadelphia', 'Eagles'), [game('football', 'Dallas Cowboys', 'Philadelphia Eagles')])).toMatchObject({ ours: 17, theirs: 24, opponent: 'Cowboys', atHome: false });
  });

  it('knows teams by their other names', () => {
    expect(teamScore(find('philadelphia', 'Sixers'), [game('basketball', 'Philadelphia 76ers', 'Boston Celtics')])).not.toBeNull();
    expect(teamScore(find('portland', 'Blazers'), [game('basketball', 'Portland Trail Blazers', 'Utah Jazz')])).not.toBeNull();
    expect(teamScore(find('los-angeles', 'LAFC'), [game('soccer', 'Los Angeles FC', 'LA Galaxy')])).toMatchObject({ opponent: 'Galaxy' });
    expect(teamScore(find('kansas-city', 'Sporting KC'), [game('soccer', 'Sporting Kansas City', 'Austin FC')])).not.toBeNull();
  });

  it("doesn't mix up teams that share a name", () => {
    expect(teamScore(find('bay-area', 'Giants'), [game('football', 'New York Giants', 'Dallas Cowboys')])).toBeNull();
  });

  it('lists a doubleheader first game first, and none with no game', () => {
    const phillies = find('philadelphia', 'Phillies');
    const over = game('baseball', 'Philadelphia Phillies', 'New York Mets', { live: false, detail: 'Final' });
    expect(teamScores(phillies, [{ ...over, live: true, detail: '2nd inning' }, over]).map(s => s.detail)).toEqual(['Final', '2nd inning']);
    expect(teamScores(phillies, [])).toEqual([]);
  });
});

describe('nationalGames', () => {
  it("is the big game, unless the reader's own team is playing in it", () => {
    const big = game('football', 'Chicago Bears', 'Dallas Cowboys', { national: 'Thursday Night' });
    const other = game('football', 'New York Jets', 'Buffalo Bills');
    expect(nationalGames(teamsFor('philadelphia'), [big, other])).toEqual([big]);
    expect(nationalGames(teamsFor('chicago'), [big, other])).toEqual([]);
  });
});

describe('liveScores', () => {
  const philly = teamsFor('philadelphia');

  it('lists every game being played, shortened to fit', () => {
    expect(
      liveScores(philly, [
        game('football', 'Philadelphia Eagles', 'Indianapolis Colts', { detail: '4th, 2:11' }),
        game('basketball', 'Minnesota Timberwolves', 'Philadelphia 76ers', { detail: 'Halftime' }),
        game('hockey', 'Philadelphia Flyers', 'New Jersey Devils', { live: false, detail: 'Final' }),
        game('baseball', 'Philadelphia Phillies', 'New York Mets', { detail: 'Delayed' }),
      ])
    ).toEqual([
      { team: 'Eagles', text: 'Eagles 24, Colts 17', when: '4th' },
      { team: 'Sixers', text: 'Sixers 17–24', when: 'Half' },
      { team: 'Phillies', text: 'Phillies 24, Mets 17', when: '' },
    ]);
  });

  it('lists a game between two of the city\'s teams once', () => {
    expect(liveScores(teamsFor('los-angeles'), [game('football', 'Los Angeles Rams', 'Los Angeles Chargers', { detail: 'OT, 1:00' })])).toEqual([{ team: 'Rams', text: 'Rams 24, Chargers 17', when: 'OT' }]);
  });
});
