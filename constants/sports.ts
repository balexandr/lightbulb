import { Region, RSSFeedConfig, SourceTrustInfo } from '@/constants/newsConfig';

export type Sport = 'football' | 'basketball' | 'baseball' | 'hockey' | 'soccer';

export const SPORT_LABELS: Record<Sport, string> = {
  football: 'Football',
  basketball: 'Basketball',
  baseball: 'Baseball',
  hockey: 'Hockey',
  soccer: 'Soccer',
};

export interface Team {
  // Unique within its city, not across them: New York and San Francisco
  // both have Giants.
  name: string;
  sport: Sport;
  // Its own feeds. None if only the city's general feeds cover it.
  feeds: SportsFeed[];
  // Tells which team a story from a general feed is about.
  keywords: RegExp;
}

export interface SportsFeed extends RSSFeedConfig {
  // Absent when the feed covers every team in its city.
  team?: string;
  // Mixes in round-ups of many teams' news.
  roundups?: boolean;
}

interface CitySports {
  teams: Team[];
  general?: SportsFeed[];
}

const TEAM_SITE: SourceTrustInfo = { outletType: 'team-site', hasCorrectionsPolicy: null, bylineTransparency: true };
const FAN_SITE: SourceTrustInfo = { outletType: 'fan-site', hasCorrectionsPolicy: null, bylineTransparency: true };
const NEWSPAPER: SourceTrustInfo = { outletType: 'newspaper', hasCorrectionsPolicy: null, bylineTransparency: true };
const NEWSROOM: SourceTrustInfo = { outletType: 'digital-native', hasCorrectionsPolicy: null, bylineTransparency: true };

function feed(name: string, url: string, trust: SourceTrustInfo): SportsFeed {
  return { name, url, trust, icon: '', fallbackImage: '', lean: 'not-applicable' };
}

// The team's own site (every NFL team's works the same way).
const nfl = (domain: string) => feed(domain, `https://www.${domain.toLowerCase()}/rss/news`, TEAM_SITE);
// The team's page on MLB.com.
const mlb = (team: string, slug = team.toLowerCase().replace(/ /g, '')) => feed(`MLB.com ${team}`, `https://www.mlb.com/${slug}/feeds/news/rss.xml`, TEAM_SITE);
// A fan site on FanSided.
const fansided = (name: string, domain = name.toLowerCase().replace(/[^a-z0-9]/g, '')) => feed(name, `https://${domain}.com/feed`, FAN_SITE);
// Any other.
const fan = (name: string, url: string) => feed(name, url, FAN_SITE);
const newsroom = (name: string, url: string) => feed(name, url, NEWSROOM);

const named = (name: string) => new RegExp(`\\b${name}\\b`);
function team(name: string, sport: Sport, feeds: SportsFeed[], keywords: RegExp): Team {
  return { name, sport, keywords, feeds: feeds.map(f => ({ ...f, team: name })) };
}
// Each league's Rumors site has a feed for every team: injuries, trades,
// signings. `slug` is the team's part of its address there.
const leagueTeam = (sport: Sport, site: string) => (name: string, slug: string, feeds: SportsFeed[], keywords = named(name)) =>
  team(name, sport, [...feeds, { ...newsroom(`${site}: ${name}`, `https://www.${site.toLowerCase().replace(/ /g, '')}.com/${slug}/feed`), roundups: true, fullStory: true }], keywords);
const football = leagueTeam('football', 'Pro Football Rumors');
const basketball = leagueTeam('basketball', 'Hoops Rumors');
const baseball = leagueTeam('baseball', 'MLB Trade Rumors');
const hockey = leagueTeam('hockey', 'Pro Hockey Rumors');
const soccer = (name: string, feeds: SportsFeed[], keywords = named(name)) => team(name, 'soccer', feeds, keywords);

// National, for hockey teams nobody else covers.
const hockeyNews = newsroom('The Hockey News', 'https://thehockeynews.com/rss/THNHOME/full');
const spurs = basketball('Spurs', 'san-antonio-spurs', [fansided('Air Alamo')]);

// Every US city with an NFL, NBA, MLB or NHL team. Each feed was fetched
// and confirmed live on 2026-12-10; do the same before adding one. Left
// out: ESPN, mostly-betting sites (Crossing Broad, CBS Sports, Mile High
// Sports), and sites that refuse automated readers (Broad Street Hockey
// and most hockey fan sites), block AI (SB Nation), or refuse our app (KSL, Denver Sports, Seattle Sports). Soccer teams are only here where somebody
// publishes a working feed.
const CITIES: Partial<Record<Region, CitySports>> = {
  philadelphia: {
    teams: [
      football('Eagles', 'philadelphia-eagles', [nfl('PhiladelphiaEagles.com')], /\b(Eagles|Birds|NFL|Sirianni|Hurts|Super Bowl)\b/),
      basketball('Sixers', 'philadelphia-76ers', [fansided('The Sixer Sense')], /\b(Sixers|76ers|NBA|Maxey|Embiid)\b/),
      baseball('Phillies', 'philadelphia-phillies', [mlb('Phillies')], /\b(Phillies|Phils|MLB|Harper)\b/),
      hockey('Flyers', 'philadelphia-flyers', [newsroom('Philly Hockey Now', 'https://phillyhockeynow.com/feed/'), fan('Flyers Nitty Gritty', 'https://flyersnittygritty.com/feed/')], /\b(Flyers|NHL|Michkov|Tocchet)\b/),
      soccer('Union', [fan('Philly Soccer Page', 'https://phillysoccerpage.net/feed/')], /\b(Union|MLS)\b/),
    ],
    general: [newsroom('PhillyVoice Sports', 'https://www.phillyvoice.com/feed/section/sports/')],
  },
  'new-york': {
    teams: [
      football('Giants', 'new-york-giants', [nfl('Giants.com')]),
      football('Jets', 'new-york-jets', [nfl('NewYorkJets.com')]),
      basketball('Knicks', 'new-york-knicks', [fansided('Daily Knicks')]),
      basketball('Nets', 'brooklyn-nets', []),
      baseball('Yankees', 'new-york-yankees', [mlb('Yankees')]),
      baseball('Mets', 'new-york-mets', [mlb('Mets')]),
      hockey('Rangers', 'new-york-rangers', [fan('Blueshirt Banter', 'https://www.blueshirtbanter.com/rss/'), newsroom('Forever Blueshirts', 'https://www.foreverblueshirts.com/feed')]),
      hockey('Islanders', 'new-york-islanders', [fansided('Eyes on Isles')]),
      hockey('Devils', 'new-jersey-devils', [fansided('Pucks and Pitchforks')]),
    ],
  },
  'los-angeles': {
    teams: [
      football('Rams', 'los-angeles-rams-news-rumors', [nfl('TheRams.com')]),
      football('Chargers', 'san-diego-chargers', [nfl('Chargers.com')]),
      basketball('Lakers', 'los-angeles-lakers', [fansided('Lake Show Life')]),
      basketball('Clippers', 'los-angeles-clippers', [fansided('Clipperholics')]),
      baseball('Dodgers', 'los-angeles-dodgers', [mlb('Dodgers')]),
      baseball('Angels', 'los-angeles-angels', [mlb('Angels')]),
      hockey('Kings', 'los-angeles-kings', [fan('Mayors Manor', 'https://mayorsmanor.com/feed')], /^(?!.*\b(?:Sacramento|No) Kings\b).*\bKings\b/),
      hockey('Ducks', 'anaheim-ducks', [fan('The Hockey Writers: Ducks', 'https://thehockeywriters.com/category/anaheim-ducks/feed/')]),
      soccer('LAFC', []),
      soccer('Galaxy', []),
    ],
    general: [feed('LA Times Sports', 'https://www.latimes.com/sports/rss2.0.xml', NEWSPAPER)],
  },
  chicago: {
    teams: [
      football('Bears', 'chicago-bears', [nfl('ChicagoBears.com')]),
      basketball('Bulls', 'chicago-bulls', [fansided('Pippen Ain’t Easy', 'pippenainteasy')]),
      baseball('Cubs', 'chicago-cubs', [mlb('Cubs')]),
      baseball('White Sox', 'chicago-white-sox', [mlb('White Sox')]),
      hockey('Blackhawks', 'chicago-blackhawks', [newsroom('Chicago Hockey Now', 'https://chicagohockeynow.com/feed/'), fansided('Blackhawk Up')]),
    ],
  },
  'bay-area': {
    teams: [
      football('49ers', 'san-francisco-49ers', [nfl('49ers.com')]),
      basketball('Warriors', 'golden-state-warriors', [fansided('Blue Man Hoop')]),
      baseball('Giants', 'san-francisco-giants', [mlb('Giants')]),
      hockey('Sharks', 'san-jose-sharks', [newsroom('San Jose Hockey Now', 'https://sanjosehockeynow.com/feed/')]),
    ],
  },
  'washington-dc': {
    teams: [
      football('Commanders', 'washington-football-team-news-rumors', [fansided('Riggo’s Rag', 'riggosrag')]),
      basketball('Wizards', 'washington-wizards', [fansided('Wiz of Awes')]),
      baseball('Nationals', 'washington-nationals', [mlb('Nationals')]),
      hockey('Capitals', 'washington-capitals', [fan('Russian Machine Never Breaks', 'https://russianmachineneverbreaks.com/feed/')]),
    ],
  },
  phoenix: {
    teams: [
      football('Cardinals', 'arizona-cardinals', [nfl('AZCardinals.com')]),
      basketball('Suns', 'phoenix-suns', [fansided('Valley of the Suns')]),
      baseball('Diamondbacks', 'arizona-diamondbacks', [mlb('Diamondbacks', 'dbacks')]),
    ],
  },
  'san-diego': {
    teams: [baseball('Padres', 'san-diego-padres', [mlb('Padres'), fan('East Village Times', 'https://eastvillagetimes.com/feed/')])],
  },
  houston: {
    teams: [
      football('Texans', 'houston-texans', [nfl('HoustonTexans.com')]),
      basketball('Rockets', 'houston-rockets', [fansided('Space City Scoop')]),
      baseball('Astros', 'houston-astros', [mlb('Astros')]),
    ],
  },
  dallas: {
    teams: [
      football('Cowboys', 'dallas-cowboys', [nfl('DallasCowboys.com')]),
      basketball('Mavericks', 'dallas-mavericks', [fansided('The Smoking Cuban')]),
      baseball('Rangers', 'texas-rangers', [mlb('Rangers')]),
      hockey('Stars', 'dallas-stars', [fansided('Blackout Dallas'), fan('The Hockey Writers: Stars', 'https://thehockeywriters.com/category/dallas-stars/feed/')]),
      soccer('FC Dallas', [fan('3rd Degree', 'https://3rddegree.net/feed/')]),
    ],
  },
  austin: {
    teams: [soccer('Austin FC', [fan('Verde All Day', 'https://verdeallday.com/feed/')]), spurs],
  },
  'san-antonio': { teams: [spurs] },
  detroit: {
    teams: [
      football('Lions', 'detroit-lions', [nfl('DetroitLions.com')]),
      basketball('Pistons', 'detroit-pistons', [fansided('Piston Powered')]),
      baseball('Tigers', 'detroit-tigers', [mlb('Tigers')]),
      hockey('Red Wings', 'detroit-red-wings', [newsroom('Detroit Hockey Now', 'https://detroithockeynow.com/feed/'), fansided('Octopus Thrower')]),
    ],
  },
  minneapolis: {
    teams: [
      football('Vikings', 'minnesota-vikings', [nfl('Vikings.com')]),
      basketball('Timberwolves', 'minnesota-timberwolves', [fansided('Dunking with Wolves')], /\b(Timberwolves|Wolves)\b/),
      baseball('Twins', 'minnesota-twins', [mlb('Twins')]),
      hockey('Wild', 'minnesota-wild', [fansided('Gone Puck Wild'), fan('The Hockey Writers: Wild', 'https://thehockeywriters.com/category/minnesota-wild/feed/')]),
    ],
    general: [newsroom('Zone Coverage', 'https://zonecoverage.com/feed/')],
  },
  'las-vegas': {
    teams: [
      football('Raiders', 'las-vegas-raiders-news-rumors', [nfl('Raiders.com')]),
      hockey('Golden Knights', 'vegas-golden-knights', [fan('SinBin.vegas', 'https://sinbin.vegas/feed/'), fansided('Vegas Hockey Knight')]),
    ],
  },
  nashville: {
    teams: [
      football('Titans', 'tennessee-titans', [nfl('TennesseeTitans.com')]),
      hockey('Predators', 'nashville-predators', [fansided('Predlines'), fan('The Hockey Writers: Predators', 'https://thehockeywriters.com/category/nashville-predators/feed/')]),
    ],
  },
  cleveland: {
    teams: [
      football('Browns', 'cleveland-browns', [nfl('ClevelandBrowns.com')]),
      basketball('Cavaliers', 'cleveland-cavaliers', [fansided('King James Gospel')]),
      baseball('Guardians', 'cleveland-guardians', [mlb('Guardians')]),
    ],
  },
  'new-orleans': {
    teams: [football('Saints', 'new-orleans-saints', [nfl('NewOrleansSaints.com')]), basketball('Pelicans', 'new-orleans-pelicans', [fansided('Pelican Debrief')])],
    general: [newsroom('Crescent City Sports', 'https://crescentcitysports.com/feed/')],
  },
  indianapolis: {
    teams: [football('Colts', 'indianapolis-colts', [nfl('Colts.com')]), basketball('Pacers', 'indiana-pacers', [fansided('8 Points, 9 Seconds', '8points9seconds')])],
  },
  columbus: {
    teams: [
      hockey('Blue Jackets', 'columbus-blue-jackets', [fansided('Union and Blue'), fan('The Hockey Writers: Blue Jackets', 'https://thehockeywriters.com/category/columbus-blue-jackets/feed/')]),
      soccer('Crew', [fan('Massive Report', 'https://massive-report.com/feed/')]),
    ],
  },
  miami: {
    teams: [
      football('Dolphins', 'miami-dolphins', [nfl('MiamiDolphins.com')]),
      basketball('Heat', 'miami-heat', [fansided('All U Can Heat')]),
      baseball('Marlins', 'miami-marlins', [mlb('Marlins')]),
      hockey('Panthers', 'florida-panthers', [newsroom('Florida Hockey Now', 'https://floridahockeynow.com/feed/')]),
    ],
  },
  milwaukee: {
    teams: [
      football('Packers', 'green-bay-packers', [nfl('Packers.com')]),
      basketball('Bucks', 'milwaukee-bucks', [fansided('Behind the Buck Pass')]),
      baseball('Brewers', 'milwaukee-brewers', [mlb('Brewers')]),
    ],
  },
  charlotte: {
    teams: [football('Panthers', 'carolina-panthers', [nfl('Panthers.com')]), basketball('Hornets', 'charlotte-hornets', [fansided('Swarm and Sting')])],
  },
  'kansas-city': {
    teams: [
      football('Chiefs', 'kansas-city-chiefs', [nfl('Chiefs.com')]),
      baseball('Royals', 'kansas-city-royals', [mlb('Royals')]),
      soccer('Sporting KC', [fan('KC Soccer Journal', 'https://kcsoccerjournal.com/feed/')]),
    ],
  },
  boston: {
    teams: [
      football('Patriots', 'new-england-patriots', [nfl('Patriots.com')]),
      basketball('Celtics', 'boston-celtics', [fansided('Hardwood Houdini')]),
      baseball('Red Sox', 'boston-red-sox', [mlb('Red Sox')]),
      hockey('Bruins', 'boston-bruins', [newsroom('Boston Hockey Now', 'https://bostonhockeynow.com/feed/')]),
      soccer('Revolution', [fan('The Blazing Musket', 'https://www.theblazingmusket.com/rss/')]),
    ],
  },
  atlanta: {
    teams: [
      football('Falcons', 'atlanta-falcons', [nfl('AtlantaFalcons.com')]),
      basketball('Hawks', 'atlanta-hawks', [fansided('Soaring Down South')]),
      baseball('Braves', 'atlanta-braves', [mlb('Braves')]),
      soccer('Atlanta United', [fan('Scarves and Spikes', 'https://scarvesandspikes.com/feed')]),
    ],
  },
  seattle: {
    teams: [
      football('Seahawks', 'seattle-seahawks', [nfl('Seahawks.com')]),
      baseball('Mariners', 'seattle-mariners', [mlb('Mariners')]),
      hockey('Kraken', 'seattle-kraken', [newsroom('Sound Of Hockey', 'https://soundofhockey.com/feed/')]),
      soccer('Sounders', [newsroom('Sounder at Heart', 'https://www.sounderatheart.com/rss/')]),
    ],
  },
  denver: {
    teams: [
      football('Broncos', 'denver-broncos', [nfl('DenverBroncos.com')]),
      basketball('Nuggets', 'denver-nuggets', []),
      baseball('Rockies', 'colorado-rockies', [mlb('Rockies')]),
      hockey('Avalanche', 'colorado-avalanche', [newsroom('Colorado Hockey Now', 'https://coloradohockeynow.com/feed/')], /\b(Avalanche|Avs)\b/),
      soccer('Rapids', [fan('Burgundy Wave', 'https://burgundywave.com/feed')]),
    ],
    general: [newsroom('DNVR', 'https://thednvr.com/feed/')],
  },
  pittsburgh: {
    teams: [
      football('Steelers', 'pittsburgh-steelers', [nfl('Steelers.com')]),
      baseball('Pirates', 'pittsburgh-pirates', [mlb('Pirates')]),
      hockey('Penguins', 'pittsburgh-penguins', [newsroom('Pittsburgh Hockey Now', 'https://pittsburghhockeynow.com/feed/')]),
    ],
  },
  baltimore: {
    teams: [football('Ravens', 'baltimore-ravens', [nfl('BaltimoreRavens.com')]), baseball('Orioles', 'baltimore-orioles', [mlb('Orioles')])],
  },
  cincinnati: {
    teams: [
      football('Bengals', 'cincinnati-bengals', [nfl('Bengals.com')]),
      baseball('Reds', 'cincinnati-reds', [mlb('Reds')]),
      soccer('FC Cincinnati', [fan('Cincinnati Soccer Talk', 'https://cincinnatisoccertalk.com/feed/')]),
    ],
  },
  tampa: {
    teams: [
      football('Buccaneers', 'tampa-bay-buccaneers', [nfl('Buccaneers.com')], /\b(Buccaneers|Bucs)\b/),
      baseball('Rays', 'tampa-bay-rays', [mlb('Rays')]),
      hockey('Lightning', 'tampa-bay-lightning', []),
    ],
    general: [feed('Tampa Bay Times Sports', 'https://www.tampabay.com/arc/outboundfeeds/rss/category/sports/?outputType=xml', NEWSPAPER), hockeyNews],
  },
  orlando: {
    teams: [basketball('Magic', 'orlando-magic', [fansided('Orlando Magic Daily')]), soccer('Orlando City', [fan('The Mane Land', 'https://themaneland.com/feed/')])],
  },
  buffalo: {
    teams: [
      football('Bills', 'buffalo-bills', [nfl('BuffaloBills.com')]),
      hockey('Sabres', 'buffalo-sabres', [newsroom('Buffalo Hockey Beat', 'https://www.buffalohockeybeat.com/feed/'), fansided('Sabre Noise')]),
    ],
  },
  portland: { teams: [basketball('Blazers', 'portland-trail-blazers', [fansided('Rip City Project')])] },
  sacramento: {
    teams: [basketball('Kings', 'sacramento-kings', [fansided('A Royal Pain')]), baseball('Athletics', 'oakland-athletics', [mlb('Athletics')])],
  },
  'st-louis': {
    teams: [baseball('Cardinals', 'st-louis-cardinals', [mlb('Cardinals')]), hockey('Blues', 'st-louis-blues', [fansided('Bleedin’ Blue'), fan('The Hockey Writers: Blues', 'https://thehockeywriters.com/category/st-louis-blues/feed/')])],
  },
  'salt-lake-city': {
    teams: [
      basketball('Jazz', 'utah-jazz', [fansided('The J Notes')]),
      hockey('Mammoth', 'utah-mammoth', []),
      soccer('Real Salt Lake', [], /\b(Real Salt Lake|RSL)\b/),
    ],
    general: [feed('Deseret News Sports', 'https://www.deseret.com/arc/outboundfeeds/rss/category/sports/?outputType=xml&size=100', NEWSPAPER), hockeyNews],
  },
  memphis: { teams: [basketball('Grizzlies', 'memphis-grizzlies', [fansided('Beale Street Bears')])] },
  'oklahoma-city': { teams: [basketball('Thunder', 'oklahoma-city-thunder', [fansided('Thunderous Intentions')])] },
  jacksonville: { teams: [football('Jaguars', 'jacksonville-jaguars', [nfl('Jaguars.com')])] },
  raleigh: {
    teams: [hockey('Hurricanes', 'carolina-hurricanes', [fansided('Cardiac Cane'), fan('The Hockey Writers: Hurricanes', 'https://thehockeywriters.com/category/carolina-hurricanes/feed/')])],
  },
};

const ALL_TEAMS = Object.values(CITIES).flatMap(city => city.teams);

// Two cities can share a team, so each feed once.
export const SPORTS_FEEDS: SportsFeed[] = [
  ...new Map(Object.values(CITIES).flatMap(city => [...city.teams.flatMap(team => team.feeds), ...(city.general ?? [])]).map(f => [f.url, f])).values(),
];

// The city's teams, less any this reader turned off.
export function teamsFor(region: Region | 'unspecified', hidden: string[] = []): Team[] {
  return (region === 'unspecified' ? [] : (CITIES[region]?.teams ?? [])).filter(team => !hidden.includes(team.name));
}

export function isTeam(name: string): boolean {
  return ALL_TEAMS.some(team => team.name === name);
}

export function sportsFeedsFor(region: Region | 'unspecified', hidden: string[] = []): SportsFeed[] {
  const teams = teamsFor(region, hidden);
  if (region === 'unspecified' || teams.length === 0) return [];
  return [...teams.flatMap(team => team.feeds), ...(CITIES[region]?.general ?? [])];
}
