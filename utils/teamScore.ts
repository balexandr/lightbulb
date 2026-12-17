import { Team } from '@/constants/sports';
import { Game } from '@/types/scores';

export interface TeamScore {
  ours: number;
  theirs: number;
  opponent: string;
  atHome: boolean;
  live: boolean;
  detail: string;
}

// Where the score service's name for a team doesn't contain ours.
const OTHER_NAMES: Record<string, string> = {
  Sixers: '76ers',
  LAFC: 'Los Angeles FC',
  'Sporting KC': 'Sporting Kansas City',
};

function isTeamNamed(team: Team, name: string): boolean {
  return [team.name, OTHER_NAMES[team.name]].some(n => n && ` ${name.toLowerCase()} `.includes(` ${n.toLowerCase()} `));
}

// The team's games today that are on or over, first to last: two for a
// doubleheader.
export function teamScores(team: Team, games: Game[]): TeamScore[] {
  return games
    .filter(g => g.sport === team.sport && (isTeamNamed(team, g.home) || isTeamNamed(team, g.away)))
    .map(game => {
      const atHome = isTeamNamed(team, game.home);
      return {
        ours: atHome ? game.homeScore : game.awayScore,
        theirs: atHome ? game.awayScore : game.homeScore,
        opponent: atHome ? game.awayShort : game.homeShort,
        atHome,
        live: game.live,
        detail: game.detail,
      };
    })
    .reverse();
}

// Football's big night game, for everyone, unless one of their own teams
// is in it and shows it already. First to last.
export function nationalGames(teams: Team[], games: Game[]): Game[] {
  return games.filter(g => g.national && !teams.some(t => teamScores(t, [g]).length > 0)).reverse();
}

export interface Headline {
  team: string;
  // "Eagles 24, Colts 17".
  text: string;
  // "4th", or empty.
  when: string;
}

// Longer than this doesn't fit beside the section names at full size:
// "Flyers 2, Rangers 3 2nd" doesn't, "Flyers 2–3 2nd" does.
const ROOM = 18;

// The games being played, for the top of the page. One where both teams
// are the city's own is listed once.
export function liveScores(teams: Team[], games: Game[]): Headline[] {
  const live = games.filter(g => g.live);
  const listed: { sport: string; team: string; opponent: string }[] = [];
  return teams.flatMap(team =>
    teamScores(team, live).flatMap(({ ours, theirs, opponent, detail }) => {
      if (listed.some(l => l.sport === team.sport && l.opponent.endsWith(team.name))) return [];
      listed.push({ sport: team.sport, team: team.name, opponent });
      const when = /\b(?:\d+(?:st|nd|rd|th)|OT)\b/.exec(detail)?.[0] ?? (detail === 'Halftime' ? 'Half' : '');
      const full = `${team.name} ${ours}, ${opponent} ${theirs}`;
      return [{ team: team.name, text: full.length + when.length + 1 > ROOM ? `${team.name} ${ours}–${theirs}` : full, when }];
    })
  );
}
