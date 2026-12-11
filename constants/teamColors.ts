import { Sport, Team } from '@/constants/sports';

// Each team's main color and the one that goes with it. Colors, not logos:
// logos are trademarks and need a license.
const COLORS: Record<Sport, Record<string, [main: string, accent: string]>> = {
  football: {
    Eagles: ['#004C54', '#A5ACAF'], Giants: ['#0B2265', '#A71930'], Jets: ['#125740', '#FFFFFF'], Rams: ['#003594', '#FFA300'],
    Chargers: ['#0080C6', '#FFC20E'], Bears: ['#0B162A', '#C83803'], '49ers': ['#AA0000', '#B3995D'], Commanders: ['#5A1414', '#FFB612'],
    Cardinals: ['#97233F', '#FFB612'], Texans: ['#03202F', '#A71930'], Cowboys: ['#003594', '#869397'], Lions: ['#0076B6', '#B0B7BC'],
    Vikings: ['#4F2683', '#FFC62F'], Raiders: ['#000000', '#A5ACAF'], Titans: ['#0C2340', '#4B92DB'], Browns: ['#311D00', '#FF3C00'],
    Saints: ['#101820', '#D3BC8D'], Colts: ['#002C5F', '#A2AAAD'], Dolphins: ['#008E97', '#FC4C02'], Packers: ['#203731', '#FFB612'],
    Panthers: ['#0085CA', '#101820'], Chiefs: ['#E31837', '#FFB81C'], Patriots: ['#002244', '#C60C30'], Falcons: ['#A71930', '#000000'],
    Seahawks: ['#002244', '#69BE28'], Broncos: ['#002244', '#FB4F14'], Steelers: ['#101820', '#FFB612'], Ravens: ['#241773', '#9E7C0C'],
    Bengals: ['#000000', '#FB4F14'], Buccaneers: ['#A71930', '#FF7900'], Bills: ['#00338D', '#C60C30'], Jaguars: ['#006778', '#D7A22A'],
  },
  basketball: {
    Sixers: ['#006BB6', '#ED174C'], Knicks: ['#006BB6', '#F58426'], Nets: ['#000000', '#FFFFFF'], Lakers: ['#552583', '#FDB927'],
    Clippers: ['#0C2340', '#C8102E'], Bulls: ['#CE1141', '#000000'], Warriors: ['#1D428A', '#FFC72C'], Wizards: ['#002B5C', '#E31837'],
    Suns: ['#1D1160', '#E56020'], Rockets: ['#CE1141', '#C4CED4'], Mavericks: ['#00538C', '#B8C4CA'], Spurs: ['#000000', '#C4CED4'],
    Pistons: ['#1D42BA', '#C8102E'], Timberwolves: ['#0C2340', '#78BE20'], Cavaliers: ['#860038', '#FDBB30'], Pelicans: ['#0C2340', '#C8102E'],
    Pacers: ['#002D62', '#FDBB30'], Heat: ['#98002E', '#F9A01B'], Bucks: ['#00471B', '#EEE1C6'], Hornets: ['#1D1160', '#00788C'],
    Celtics: ['#007A33', '#BA9653'], Hawks: ['#C8102E', '#FDB927'], Nuggets: ['#0E2240', '#FEC524'], Magic: ['#0077C0', '#C4CED4'],
    Blazers: ['#000000', '#E03A3E'], Kings: ['#5A2D81', '#C4CED4'], Jazz: ['#002B5C', '#F9A01B'], Grizzlies: ['#12173F', '#5D76A9'],
    Thunder: ['#007AC1', '#EF3B24'],
  },
  baseball: {
    Phillies: ['#E81828', '#002D72'], Yankees: ['#0C2340', '#C4CED3'], Mets: ['#002D72', '#FF5910'], Dodgers: ['#005A9C', '#EF3E42'],
    Angels: ['#BA0021', '#003263'], Cubs: ['#0E3386', '#CC3433'], 'White Sox': ['#27251F', '#C4CED4'], Giants: ['#27251F', '#FD5A1E'],
    Nationals: ['#AB0003', '#14225A'], Diamondbacks: ['#A71930', '#E3D4AD'], Padres: ['#2F241D', '#FFC425'], Astros: ['#002D62', '#EB6E1F'],
    Rangers: ['#003278', '#C0111F'], Tigers: ['#0C2340', '#FA4616'], Twins: ['#002B5C', '#D31145'], Guardians: ['#00385D', '#E50022'],
    Marlins: ['#000000', '#00A3E0'], Brewers: ['#12284B', '#FFC52F'], Royals: ['#004687', '#BD9B60'], 'Red Sox': ['#BD3039', '#0C2340'],
    Braves: ['#13274F', '#CE1141'], Mariners: ['#0C2C56', '#005C5C'], Rockies: ['#33006F', '#C4CED4'], Pirates: ['#27251F', '#FDB827'],
    Orioles: ['#DF4601', '#000000'], Reds: ['#C6011F', '#000000'], Rays: ['#092C5C', '#8FBCE6'], Athletics: ['#003831', '#EFB21E'],
    Cardinals: ['#C41E3A', '#0C2340'],
  },
  hockey: {
    Flyers: ['#F74902', '#000000'], Rangers: ['#0038A8', '#CE1126'], Islanders: ['#00539B', '#F47D30'], Devils: ['#CE1126', '#000000'],
    Kings: ['#111111', '#A2AAAD'], Ducks: ['#111111', '#F47A38'], Blackhawks: ['#CF0A2C', '#000000'], Sharks: ['#006D75', '#EA7200'],
    Capitals: ['#041E42', '#C8102E'], Stars: ['#006847', '#8F8F8C'], 'Red Wings': ['#CE1126', '#FFFFFF'], Wild: ['#154734', '#A6192E'],
    'Golden Knights': ['#333F42', '#B4975A'], Predators: ['#FFB81C', '#041E42'], 'Blue Jackets': ['#002654', '#CE1126'], Panthers: ['#041E42', '#C8102E'],
    Bruins: ['#111111', '#FFB81C'], Kraken: ['#001628', '#99D9D9'], Avalanche: ['#6F263D', '#236192'], Penguins: ['#111111', '#FCB514'],
    Lightning: ['#002868', '#FFFFFF'], Sabres: ['#003087', '#FFB81C'], Blues: ['#002F87', '#FCB514'], Mammoth: ['#090909', '#6CACE4'],
    Hurricanes: ['#CC0000', '#111111'],
  },
  soccer: {
    Union: ['#071B2C', '#B1872D'], LAFC: ['#000000', '#C39E6D'], Galaxy: ['#00245D', '#FFD200'], 'FC Dallas': ['#BF0D3E', '#0E2240'],
    'Austin FC': ['#000000', '#00B140'], Crew: ['#000000', '#FEDD00'], 'Sporting KC': ['#002F65', '#91B0D5'], Revolution: ['#0A2240', '#CE0E2D'],
    'Atlanta United': ['#80000A', '#A19060'], Sounders: ['#236192', '#5D9741'], Rapids: ['#862633', '#8BB8E8'], 'FC Cincinnati': ['#003087', '#FE5000'],
    'Orlando City': ['#633492', '#FDE192'], 'Real Salt Lake': ['#B30838', '#013A81'],
  },
};

const INK = '#11181C';
// WCAG relative luminance, 0 to 1.
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export interface TeamColors {
  main: string;
  accent: string;
  // Readable on the main color.
  text: string;
}

export function teamColors({ sport, name }: Pick<Team, 'sport' | 'name'>): TeamColors {
  const [main, accent] = COLORS[sport][name] ?? ['#11181C', '#FFD91A'];
  const light = luminance(main);
  // Whichever of white and ink stands out more.
  const text = 1.05 / (light + 0.05) >= (light + 0.05) / (luminance(INK) + 0.05) ? '#FFFFFF' : INK;
  return { main, accent, text };
}

export function hasTeamColors({ sport, name }: Pick<Team, 'sport' | 'name'>): boolean {
  return name in COLORS[sport];
}
