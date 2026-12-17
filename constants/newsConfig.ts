// §17.2: a static, on-device, no-AI-call trust signal - three factual,
// independently-checkable questions rather than a single rolled-up score.
// A bare number invites "who decided this" scrutiny (docs/TECHNICAL_GUIDE.md
// §17.2); a checklist of specific claims is easier to challenge and correct.
// Self-assessed from publicly available information as of 2026-09 - verify
// before relying on it for anything beyond an in-app transparency signal,
// same caveat as §13's source list.
export type OutletType = 'public-broadcaster' | 'newspaper' | 'digital-native' | 'team-site' | 'fan-site';

export interface SourceTrustInfo {
  outletType: OutletType;
  // Publishes a corrections/clarifications policy or practice. null: not
  // verified either way (shown as such - never guessed).
  hasCorrectionsPolicy: boolean | null;
  // Articles are attributed to a named reporter, not just "Staff" or unsigned.
  bylineTransparency: boolean;
}

// Display logic for this checklist (describeSourceTrust) lives in
// utils/sourceTrust.ts, not here - this file is data/types only, same split
// RSS_FEEDS/REGION_LABELS already have with utils/relevanceTeaser.ts.

// A coarse, self-assessed general characterization - not a scientific
// rating, and individual articles from any outlet can cut against its
// general lean. Two consumers: §17.7 (detecting when a reader opens a
// source unlike their own stated political stance) and §16.3's per-card
// lean badge (LEAN_LABELS below) - both purely descriptive, never scored
// or ranked. 'not-applicable' is for sources that aren't general-interest
// political-news editorial outlets (tech trade press) -
// they never count toward §17.7's tally and never show a badge. Same
// self-assessed caveat as §17.2/§13's source list - verify/revisit before
// leaning on this for anything beyond in-app transparency framing.
export type LeanTag = 'left-leaning' | 'center' | 'right-leaning' | 'not-applicable';

// §16.3's card-level indicator: null means "don't show a badge at all"
// (not-applicable sources), not "show an empty one." Deliberately no
// color-coding by political side (no red/blue) - text only, consistent
// with §17.2's checklist-not-score approach to avoiding a "who decided
// this" reaction.
export const LEAN_LABELS: Record<LeanTag, string | null> = {
  'left-leaning': 'Left-leaning',
  center: 'Center',
  'right-leaning': 'Right-leaning',
  'not-applicable': null,
};

// §17.4: the small set of regions this app currently has (or buckets
// preferences into) - not a full state list. Each named city is its own
// value rather than folded into its broad region because it has an actual
// hyperlocal source layer (see RSS_FEEDS below); the broad regions
// (northeast/midwest/south/west) are the fallback for readers outside all
// of the named cities. Extend this as more hyperlocal layers get built,
// not preemptively - each new city needs a real, fetched-and-verified RSS
// source the same way these did (§11's own instruction), not a guess.
export type Region =
  | 'philadelphia'
  | 'new-york'
  | 'los-angeles'
  | 'chicago'
  | 'bay-area'
  | 'washington-dc'
  | 'phoenix'
  | 'san-diego'
  | 'houston'
  | 'dallas'
  | 'austin'
  | 'san-antonio'
  | 'detroit'
  | 'minneapolis'
  | 'las-vegas'
  | 'nashville'
  | 'cleveland'
  | 'new-orleans'
  | 'indianapolis'
  | 'columbus'
  | 'miami'
  | 'milwaukee'
  | 'charlotte'
  | 'kansas-city'
  | 'boston'
  | 'atlanta'
  | 'seattle'
  | 'denver'
  | 'pittsburgh'
  | 'baltimore'
  | 'cincinnati'
  | 'tampa'
  | 'orlando'
  | 'buffalo'
  | 'portland'
  | 'sacramento'
  | 'st-louis'
  | 'salt-lake-city'
  | 'memphis'
  | 'oklahoma-city'
  | 'jacksonville'
  | 'raleigh'
  | 'northeast'
  | 'midwest'
  | 'south'
  | 'west'
  | 'outside-us';

// Short display labels for compact UI (e.g. §17.1's "Relevant to you: X"
// card badge). Deliberately separate from preferences.tsx's own location-picker
// labels ("Philadelphia, PA", "Northeast (other)") - those need to read
// well as a list of choices, this needs to read well inline in a small tag.
// The named cities - each has at least one local source below.
export const CITY_REGIONS: Region[] = [
  'philadelphia', 'new-york', 'los-angeles', 'chicago', 'bay-area', 'washington-dc',
  'phoenix', 'san-diego', 'houston', 'dallas', 'austin', 'san-antonio', 'detroit',
  'minneapolis', 'las-vegas', 'nashville', 'cleveland', 'new-orleans', 'indianapolis',
  'columbus', 'miami', 'milwaukee', 'charlotte', 'kansas-city',
  'boston', 'atlanta', 'seattle', 'denver', 'pittsburgh', 'baltimore', 'cincinnati', 'tampa', 'orlando',
  'buffalo', 'portland', 'sacramento', 'st-louis', 'salt-lake-city', 'memphis', 'oklahoma-city', 'jacksonville', 'raleigh',
];

export const REGION_LABELS: Record<Region, string> = {
  philadelphia: 'Philadelphia',
  'new-york': 'New York City',
  'los-angeles': 'Los Angeles',
  chicago: 'Chicago',
  'bay-area': 'the Bay Area',
  'washington-dc': 'Washington, D.C.',
  phoenix: 'Phoenix',
  'san-diego': 'San Diego',
  houston: 'Houston',
  dallas: 'Dallas–Fort Worth',
  austin: 'Austin',
  'san-antonio': 'San Antonio',
  detroit: 'Detroit',
  minneapolis: 'Minneapolis–St. Paul',
  'las-vegas': 'Las Vegas',
  nashville: 'Nashville',
  cleveland: 'Cleveland',
  'new-orleans': 'New Orleans',
  indianapolis: 'Indianapolis',
  columbus: 'Columbus',
  miami: 'Miami',
  milwaukee: 'Milwaukee',
  charlotte: 'Charlotte',
  'kansas-city': 'Kansas City',
  boston: 'Boston',
  atlanta: 'Atlanta',
  seattle: 'Seattle',
  denver: 'Denver',
  pittsburgh: 'Pittsburgh',
  baltimore: 'Baltimore',
  cincinnati: 'Cincinnati',
  tampa: 'Tampa Bay',
  orlando: 'Orlando',
  buffalo: 'Buffalo',
  portland: 'Portland',
  sacramento: 'Sacramento',
  'st-louis': 'St. Louis',
  'salt-lake-city': 'Salt Lake City',
  memphis: 'Memphis',
  'oklahoma-city': 'Oklahoma City',
  jacksonville: 'Jacksonville',
  raleigh: 'Raleigh–Durham',
  northeast: 'the Northeast',
  midwest: 'the Midwest',
  south: 'the South',
  west: 'the West',
  'outside-us': 'outside the U.S.',
};

export interface RSSFeedConfig {
  name: string;
  url: string;
  icon: string;
  fallbackImage: string;
  trust: SourceTrustInfo;
  lean: LeanTag;
  // Set only for local sources: the cities it covers (a statewide outlet
  // covers several). Fetched, grouped into "Local News" in the Filter Menu
  // and on by default only for readers in one of them (see
  // feedServesRegion and services/newsService.ts).
  localRegions?: Region[];
  // Its feed carries whole stories, and its robots.txt allows AI, so
  // Illuminate may work from them.
  fullStory?: boolean;
  // Items to leave out, by headline or address.
  skip?: RegExp;
  // Items to leave out by the outlet's own tags: for one that covers more
  // than the reader's city, as WHYY covers Delaware too.
  skipCategory?: RegExp;
}

export function isLocalFeed(feed: RSSFeedConfig): boolean {
  return (feed.localRegions?.length ?? 0) > 0;
}

export function feedServesRegion(feed: RSSFeedConfig, region: Region | 'unspecified'): boolean {
  return region !== 'unspecified' && (feed.localRegions?.includes(region) ?? false);
}

export const RSS_FEEDS: RSSFeedConfig[] = [
  {
    name: 'BBC',
    url: 'https://feeds.bbci.co.uk/news/world/rss.xml',
    icon: 'https://www.bbc.com/favicon.ico',
    fallbackImage: 'https://www.bbc.co.uk/iplayer/images/bbc-blocks-dark.png',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: true, bylineTransparency: true },
    lean: 'center',
  },
  {
    name: 'NPR',
    url: 'https://feeds.npr.org/1001/rss.xml',
    icon: 'https://media.npr.org/chrome/favicon/favicon.ico',
    fallbackImage: 'https://prod-eks-static-assets.npr.org/chrome_svg/npr-logo-2025.svg',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: true, bylineTransparency: true },
    lean: 'left-leaning',
  },
  {
    name: 'Ars Technica',
    url: 'https://feeds.arstechnica.com/arstechnica/index',
    icon: 'https://arstechnica.com/favicon.ico',
    fallbackImage: 'https://cdn.arstechnica.net/wp-content/uploads/2016/10/cropped-ars-logo-512_480-270x270.png',
    trust: { outletType: 'digital-native', hasCorrectionsPolicy: true, bylineTransparency: true },
    lean: 'not-applicable', // tech trade press, not general political-news coverage
  },
  {
    name: 'TechCrunch',
    url: 'https://techcrunch.com/feed/',
    icon: 'https://techcrunch.com/wp-content/uploads/2015/02/cropped-cropped-favicon-gradient.png',
    fallbackImage: 'https://techcrunch.com/wp-content/uploads/2015/02/cropped-cropped-favicon-gradient.png',
    trust: { outletType: 'digital-native', hasCorrectionsPolicy: true, bylineTransparency: true },
    lean: 'not-applicable',
  },
  {
    name: 'The Guardian',
    url: 'https://www.theguardian.com/world/rss',
    icon: 'https://www.theguardian.com/favicon.ico',
    fallbackImage: 'https://assets.guim.co.uk/images/guardian-logo-rss.c45beb1bafa34b347ac333af2e6fe23f.png',
    trust: { outletType: 'newspaper', hasCorrectionsPolicy: true, bylineTransparency: true },
    lean: 'left-leaning',
  },
  {
    name: 'PBS NewsHour',
    url: 'https://www.pbs.org/newshour/feeds/rss/headlines',
    icon: 'https://www.pbs.org/favicon.ico',
    fallbackImage: 'https://www.pbs.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
  },
  {
    name: 'Al Jazeera',
    url: 'https://www.aljazeera.com/xml/rss/all.xml',
    icon: 'https://www.aljazeera.com/favicon.ico',
    fallbackImage: 'https://www.aljazeera.com/images/logo_aje.png',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: true, bylineTransparency: true },
    lean: 'left-leaning',
  },
  {
    name: 'CBC',
    url: 'https://www.cbc.ca/cmlink/rss-topstories',
    icon: 'https://www.cbc.ca/favicon.ico',
    fallbackImage: 'https://www.cbc.ca/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: true, bylineTransparency: true },
    lean: 'center',
  },
  {
    name: 'NYTimes',
    url: 'https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml',
    icon: 'https://www.nytimes.com/favicon.ico',
    fallbackImage: 'https://static01.nyt.com/images/icons/t_logo_291_black.png',
    trust: { outletType: 'newspaper', hasCorrectionsPolicy: true, bylineTransparency: true },
    lean: 'left-leaning',
  },
  {
    name: 'Wired',
    url: 'https://www.wired.com/feed/rss',
    icon: 'https://www.wired.com/favicon.ico',
    fallbackImage: 'https://www.wired.com/verso/static/wired/assets/favicon.ico',
    trust: { outletType: 'digital-native', hasCorrectionsPolicy: true, bylineTransparency: true },
    lean: 'not-applicable',
  },
  {
    name: 'Engadget',
    url: 'https://www.engadget.com/rss.xml',
    icon: 'https://www.engadget.com/apple-touch-icon.png',
    fallbackImage: 'https://www.engadget.com/apple-touch-icon.png',
    trust: { outletType: 'digital-native', hasCorrectionsPolicy: true, bylineTransparency: true },
    lean: 'not-applicable',
  },
  {
    name: 'KFF Health News',
    url: 'https://kffhealthnews.org/feed/',
    icon: 'https://kffhealthnews.org/favicon.ico',
    fallbackImage: 'https://kffhealthnews.org/favicon.ico',
    trust: { outletType: 'digital-native', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    // Its radio segments.
    skip: /^Listen\b/,
  },
  {
    name: 'The Center Square',
    url: 'https://www.thecentersquare.com/search/?f=rss&t=article&c=national&l=25&s=start_time&sd=desc',
    icon: 'https://www.thecentersquare.com/favicon.ico',
    fallbackImage: 'https://www.thecentersquare.com/favicon.ico',
    trust: { outletType: 'digital-native', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'right-leaning',
    skip: /\/opinion\//,
  },
  // §17.4 hyperlocal layer. Fetched and confirmed live RSS 2.0 with real
  // items as of 2026-09-21 (§11's own instruction - a search-engine result
  // isn't enough). WHYY's general feed mixes in some non-article "Newscast"
  // audio-segment stubs alongside real articles - acceptable noise, not
  // disqualifying, similar to other sources' known quirks (§8).
  {
    name: 'WHYY',
    url: 'https://whyy.org/feed/',
    icon: 'https://whyy.org/favicon.ico',
    fallbackImage: 'https://whyy.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: true, bylineTransparency: true },
    lean: 'center',
    localRegions: ['philadelphia'],
    // Hourly newscasts and show episodes: programs, not stories.
    skip: /\/episodes\//,
    // Its Delaware desk. Whole tags only: "Delaware County" is Delco.
    skipCategory: /^(Delaware|First State Focus|Sussex County|Kent County|New Castle County|Wilmington|Dover|Lewes|Rehoboth Beach)$/i,
  },
  {
    name: 'Billy Penn',
    url: 'https://billypenn.com/feed/',
    icon: 'https://billypenn.com/favicon.ico',
    fallbackImage: 'https://billypenn.com/favicon.ico',
    trust: { outletType: 'digital-native', hasCorrectionsPolicy: true, bylineTransparency: true },
    lean: 'center',
    localRegions: ['philadelphia'],
  },
  // More §17.4 hyperlocal layers, one real source per city so far - each
  // fetched and confirmed live RSS 2.0 with real items as of 2026-09-25,
  // not just found via search (§11's own instruction). Several obvious
  // picks failed this check: LAist (laist.com) - the natural first choice
  // for LA - has no working RSS endpoint at any guessed path, so LA
  // Public Press was used instead; DCist is fully shut down (confirmed
  // 404, not just slow); KQED's naive `kqed.org/feed` and `/rss` guesses
  // also 404'd before the actual working `ww2.kqed.org/news/feed/` was
  // found.
  {
    name: 'Gothamist',
    url: 'https://gothamist.com/feed',
    icon: 'https://gothamist.com/favicon.ico',
    fallbackImage: 'https://gothamist.com/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: true, bylineTransparency: true },
    lean: 'center',
    localRegions: ['new-york'],
  },
  {
    name: 'LA Public Press',
    url: 'https://lapublicpress.org/feed/',
    icon: 'https://lapublicpress.org/favicon.ico',
    fallbackImage: 'https://lapublicpress.org/favicon.ico',
    trust: { outletType: 'digital-native', hasCorrectionsPolicy: true, bylineTransparency: true },
    lean: 'center',
    localRegions: ['los-angeles'],
  },
  {
    name: 'Block Club Chicago',
    url: 'https://blockclubchicago.org/feed/',
    icon: 'https://blockclubchicago.org/favicon.ico',
    fallbackImage: 'https://blockclubchicago.org/favicon.ico',
    trust: { outletType: 'digital-native', hasCorrectionsPolicy: true, bylineTransparency: true },
    lean: 'center',
    localRegions: ['chicago'],
  },
  {
    name: 'KQED',
    url: 'https://ww2.kqed.org/news/feed/',
    icon: 'https://www.kqed.org/favicon.ico',
    fallbackImage: 'https://www.kqed.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: true, bylineTransparency: true },
    lean: 'center',
    localRegions: ['bay-area'],
  },
  {
    name: 'WTOP',
    url: 'https://wtop.com/feed/',
    icon: 'https://wtop.com/favicon.ico',
    fallbackImage: 'https://wtop.com/favicon.ico',
    trust: { outletType: 'digital-native', hasCorrectionsPolicy: true, bylineTransparency: true },
    lean: 'center',
    localRegions: ['washington-dc'],
  },
  // Local outlets whose robots.txt allows AI to read full articles (see
  // utils/fullTextHosts.ts), added 2026-12-09. Each feed fetched that day
  // and confirmed to have current items. Several NPR stations' main feeds
  // are empty or years stale, so a fresh section feed (politics,
  // education) is used instead - recheck if one goes quiet.
  // hasCorrectionsPolicy is true only where a policy page was found that
  // day; null where it wasn't confirmed either way.
  {
    name: 'KJZZ',
    url: 'https://www.kjzz.org/news.rss',
    icon: 'https://www.kjzz.org/favicon.ico',
    fallbackImage: 'https://www.kjzz.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: true, bylineTransparency: true },
    lean: 'center',
    localRegions: ['phoenix'],
  },
  {
    name: 'KPBS',
    url: 'https://www.kpbs.org/index.rss',
    icon: 'https://www.kpbs.org/favicon.ico',
    fallbackImage: 'https://www.kpbs.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['san-diego'],
  },
  {
    name: 'CalMatters',
    url: 'https://calmatters.org/feed/',
    icon: 'https://calmatters.org/favicon.ico',
    fallbackImage: 'https://calmatters.org/favicon.ico',
    trust: { outletType: 'digital-native', hasCorrectionsPolicy: true, bylineTransparency: true },
    lean: 'center',
    localRegions: ['los-angeles', 'bay-area', 'san-diego', 'sacramento'],
  },
  {
    name: 'Texas Tribune',
    url: 'https://www.texastribune.org/feed/',
    icon: 'https://www.texastribune.org/favicon.ico',
    fallbackImage: 'https://www.texastribune.org/favicon.ico',
    trust: { outletType: 'digital-native', hasCorrectionsPolicy: true, bylineTransparency: true },
    lean: 'center',
    localRegions: ['houston', 'dallas', 'austin', 'san-antonio'],
  },
  {
    name: 'TPR',
    url: 'https://www.tpr.org/news.rss',
    icon: 'https://www.tpr.org/favicon.ico',
    fallbackImage: 'https://www.tpr.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['san-antonio'],
  },
  {
    name: 'WDET',
    url: 'https://wdet.org/feed/',
    icon: 'https://wdet.org/favicon.ico',
    fallbackImage: 'https://wdet.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['detroit'],
  },
  {
    name: 'MPR News',
    url: 'https://www.mprnews.org/feed/homepage',
    icon: 'https://www.mprnews.org/favicon.ico',
    fallbackImage: 'https://www.mprnews.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: true, bylineTransparency: true },
    lean: 'center',
    localRegions: ['minneapolis'],
  },
  {
    name: 'The Nevada Independent',
    url: 'https://thenevadaindependent.com/feed',
    icon: 'https://thenevadaindependent.com/favicon.ico',
    fallbackImage: 'https://thenevadaindependent.com/favicon.ico',
    trust: { outletType: 'digital-native', hasCorrectionsPolicy: true, bylineTransparency: true },
    lean: 'center',
    localRegions: ['las-vegas'],
  },
  {
    name: 'WPLN',
    url: 'https://wpln.org/feed/',
    icon: 'https://wpln.org/favicon.ico',
    fallbackImage: 'https://wpln.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['nashville'],
  },
  {
    name: 'Signal Cleveland',
    url: 'https://signalcleveland.org/feed/',
    icon: 'https://signalcleveland.org/favicon.ico',
    fallbackImage: 'https://signalcleveland.org/favicon.ico',
    trust: { outletType: 'digital-native', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['cleveland'],
  },
  {
    name: 'The Lens',
    url: 'https://thelensnola.org/feed/',
    icon: 'https://thelensnola.org/favicon.ico',
    fallbackImage: 'https://thelensnola.org/favicon.ico',
    trust: { outletType: 'digital-native', hasCorrectionsPolicy: true, bylineTransparency: true },
    lean: 'center',
    localRegions: ['new-orleans'],
  },
  {
    name: 'WWNO',
    url: 'https://www.wwno.org/politics.rss',
    icon: 'https://www.wwno.org/favicon.ico',
    fallbackImage: 'https://www.wwno.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: true, bylineTransparency: true },
    lean: 'center',
    localRegions: ['new-orleans'],
  },
  {
    name: 'WFYI',
    url: 'https://www.wfyi.org/education.rss',
    icon: 'https://www.wfyi.org/favicon.ico',
    fallbackImage: 'https://www.wfyi.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['indianapolis'],
  },
  {
    name: 'WOSU',
    url: 'https://www.wosu.org/news.rss',
    icon: 'https://www.wosu.org/favicon.ico',
    fallbackImage: 'https://www.wosu.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['columbus'],
  },
  {
    name: 'WLRN',
    url: 'https://www.wlrn.org/government-politics.rss',
    icon: 'https://www.wlrn.org/favicon.ico',
    fallbackImage: 'https://www.wlrn.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['miami'],
  },
  {
    name: 'WUWM',
    url: 'https://www.wuwm.com/government-politics.rss',
    icon: 'https://www.wuwm.com/favicon.ico',
    fallbackImage: 'https://www.wuwm.com/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: true, bylineTransparency: true },
    lean: 'center',
    localRegions: ['milwaukee'],
  },
  {
    name: 'WFAE',
    url: 'https://www.wfae.org/news.rss',
    icon: 'https://www.wfae.org/favicon.ico',
    fallbackImage: 'https://www.wfae.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: true, bylineTransparency: true },
    lean: 'center',
    localRegions: ['charlotte'],
  },
  {
    name: 'KCUR',
    url: 'https://www.kcur.org/news.rss',
    icon: 'https://www.kcur.org/favicon.ico',
    fallbackImage: 'https://www.kcur.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: true, bylineTransparency: true },
    lean: 'center',
    localRegions: ['kansas-city'],
  },
  // Added 2026-12-10, so that every US city with a big-league team has
  // local news too. Each feed fetched that day and confirmed current.
  {
    name: 'GBH',
    url: 'https://www.wgbh.org/news/local.rss',
    icon: 'https://www.wgbh.org/favicon.ico',
    fallbackImage: 'https://www.wgbh.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['boston'],
  },
  {
    name: 'CommonWealth Beacon',
    url: 'https://commonwealthbeacon.org/feed/',
    icon: 'https://commonwealthbeacon.org/favicon.ico',
    fallbackImage: 'https://commonwealthbeacon.org/favicon.ico',
    trust: { outletType: 'digital-native', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['boston'],
  },
  {
    name: 'WBUR',
    url: 'https://www.wbur.org/feed',
    icon: 'https://www.wbur.org/favicon.ico',
    fallbackImage: 'https://www.wbur.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['boston'],
  },
  {
    name: 'Rough Draft Atlanta',
    url: 'https://roughdraftatlanta.com/feed/',
    icon: 'https://roughdraftatlanta.com/favicon.ico',
    fallbackImage: 'https://roughdraftatlanta.com/favicon.ico',
    trust: { outletType: 'digital-native', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['atlanta'],
  },
  {
    name: 'Capital B Atlanta',
    url: 'https://atlanta.capitalbnews.org/feed/',
    icon: 'https://atlanta.capitalbnews.org/favicon.ico',
    fallbackImage: 'https://atlanta.capitalbnews.org/favicon.ico',
    trust: { outletType: 'digital-native', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['atlanta'],
  },
  {
    name: 'Seattle Times',
    url: 'https://www.seattletimes.com/seattle-news/feed/',
    icon: 'https://www.seattletimes.com/favicon.ico',
    fallbackImage: 'https://www.seattletimes.com/favicon.ico',
    trust: { outletType: 'newspaper', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['seattle'],
  },
  {
    name: 'KNKX',
    url: 'https://www.knkx.org/news.rss',
    icon: 'https://www.knkx.org/favicon.ico',
    fallbackImage: 'https://www.knkx.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['seattle'],
  },
  {
    name: 'Denverite',
    url: 'https://denverite.com/feed/',
    icon: 'https://denverite.com/favicon.ico',
    fallbackImage: 'https://denverite.com/favicon.ico',
    trust: { outletType: 'digital-native', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['denver'],
  },
  {
    name: 'CPR News',
    url: 'https://www.cpr.org/feed/',
    icon: 'https://www.cpr.org/favicon.ico',
    fallbackImage: 'https://www.cpr.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['denver'],
  },
  {
    name: 'Colorado Newsline',
    url: 'https://coloradonewsline.com/feed/',
    icon: 'https://coloradonewsline.com/wp-content/uploads/2020/06/cropped-ColoradoNewslineSq2-32x32.jpg',
    fallbackImage: 'https://coloradonewsline.com/wp-content/uploads/2020/06/cropped-ColoradoNewslineSq2-32x32.jpg',
    trust: { outletType: 'digital-native', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['denver'],
    // Opinion, and Washington stories from its parent company.
    skip: /^Commentary:|\/repub\//,
  },
  {
    name: 'PublicSource',
    url: 'https://www.publicsource.org/feed/',
    icon: 'https://www.publicsource.org/favicon.ico',
    fallbackImage: 'https://www.publicsource.org/favicon.ico',
    trust: { outletType: 'digital-native', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['pittsburgh'],
  },
  {
    name: 'WESA',
    url: 'https://www.wesanews.org/politics-government.rss',
    icon: 'https://www.wesanews.org/favicon.ico',
    fallbackImage: 'https://www.wesanews.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['pittsburgh'],
  },
  {
    name: 'The Baltimore Banner',
    url: 'https://www.thebanner.com/arc/outboundfeeds/rss/',
    icon: 'https://www.thebanner.com/favicon.ico',
    fallbackImage: 'https://www.thebanner.com/favicon.ico',
    trust: { outletType: 'digital-native', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['baltimore'],
  },
  {
    name: 'WYPR',
    url: 'https://www.wypr.org/wypr-news.rss',
    icon: 'https://www.wypr.org/favicon.ico',
    fallbackImage: 'https://www.wypr.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['baltimore'],
  },
  {
    name: 'WVXU',
    url: 'https://www.wvxu.org/local-news.rss',
    icon: 'https://www.wvxu.org/favicon.ico',
    fallbackImage: 'https://www.wvxu.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['cincinnati'],
  },
  {
    name: 'WUSF',
    url: 'https://www.wusf.org/local-state.rss',
    icon: 'https://www.wusf.org/favicon.ico',
    fallbackImage: 'https://www.wusf.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['tampa'],
  },
  {
    name: 'Central Florida Public Media',
    url: 'https://www.cfpublic.org/politics.rss',
    icon: 'https://www.cfpublic.org/favicon.ico',
    fallbackImage: 'https://www.cfpublic.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['orlando'],
  },
  {
    name: 'Orlando Weekly',
    url: 'https://www.orlandoweekly.com/feed/',
    icon: 'https://www.orlandoweekly.com/favicon.ico',
    fallbackImage: 'https://www.orlandoweekly.com/favicon.ico',
    trust: { outletType: 'newspaper', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['orlando'],
  },
  {
    name: 'BTPM',
    url: 'https://www.btpm.org/local.rss',
    icon: 'https://www.btpm.org/favicon.ico',
    fallbackImage: 'https://www.btpm.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['buffalo'],
  },
  {
    name: 'OPB',
    url: 'https://www.opb.org/arc/outboundfeeds/rss/?outputType=xml',
    icon: 'https://www.opb.org/favicon.ico',
    fallbackImage: 'https://www.opb.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['portland'],
  },
  {
    name: 'Abridged',
    url: 'https://abridged.org/feed/',
    icon: 'https://abridged.org/favicon.ico',
    fallbackImage: 'https://abridged.org/favicon.ico',
    trust: { outletType: 'digital-native', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['sacramento'],
  },
  {
    name: 'St. Louis Public Radio',
    url: 'https://www.stlpr.org/government-politics-issues.rss',
    icon: 'https://www.stlpr.org/favicon.ico',
    fallbackImage: 'https://www.stlpr.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['st-louis'],
  },
  {
    name: 'KUER',
    url: 'https://www.kuer.org/politics-government.rss',
    icon: 'https://www.kuer.org/favicon.ico',
    fallbackImage: 'https://www.kuer.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['salt-lake-city'],
  },
  {
    name: 'MLK50',
    url: 'https://mlk50.com/feed/',
    icon: 'https://mlk50.com/favicon.ico',
    fallbackImage: 'https://mlk50.com/favicon.ico',
    trust: { outletType: 'digital-native', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['memphis'],
  },
  {
    name: 'Tennessee Lookout',
    url: 'https://tennesseelookout.com/feed/',
    icon: 'https://tennesseelookout.com/favicon.ico',
    fallbackImage: 'https://tennesseelookout.com/favicon.ico',
    trust: { outletType: 'digital-native', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['memphis'],
    // Washington stories from its parent company.
    skip: /\/repub\//,
  },
  {
    name: 'OKC Free Press',
    url: 'https://freepressokc.com/feed/',
    icon: 'https://freepressokc.com/favicon.ico',
    fallbackImage: 'https://freepressokc.com/favicon.ico',
    trust: { outletType: 'digital-native', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['oklahoma-city'],
  },
  {
    name: 'KOSU',
    url: 'https://www.kosu.org/local-news.rss',
    icon: 'https://www.kosu.org/favicon.ico',
    fallbackImage: 'https://www.kosu.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['oklahoma-city'],
  },
  {
    name: 'Jacksonville Today',
    url: 'https://jaxtoday.org/feed/',
    icon: 'https://jaxtoday.org/favicon.ico',
    fallbackImage: 'https://jaxtoday.org/favicon.ico',
    trust: { outletType: 'digital-native', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['jacksonville'],
  },
  {
    name: 'WUNC',
    url: 'https://www.wunc.org/news.rss',
    icon: 'https://www.wunc.org/favicon.ico',
    fallbackImage: 'https://www.wunc.org/favicon.ico',
    trust: { outletType: 'public-broadcaster', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['raleigh'],
  },
  {
    name: 'INDY Week',
    url: 'https://indyweek.com/feed/',
    icon: 'https://indyweek.com/favicon.ico',
    fallbackImage: 'https://indyweek.com/favicon.ico',
    trust: { outletType: 'newspaper', hasCorrectionsPolicy: null, bylineTransparency: true },
    lean: 'center',
    localRegions: ['raleigh'],
  },
];

// Whether Reddit fetching is enabled is a server-driven feature flag now
// (see types/featureFlags.ts, app/api/flags+api.ts) rather than a hardcoded
// constant here - unauthenticated JSON-endpoint scraping is against
// Reddit's User Agreement (docs/TECHNICAL_GUIDE.md §12.1), so it defaults
// off, but can be flipped via a Render env var without a client rebuild.
export const REDDIT_SUBREDDITS = [
  'worldnews',
  'technology',
  'science',
  'futurology',
  'geopolitics',
  'space',
  'europe',
  'Economics',
] as const;

export const TRUSTED_NEWS_DOMAINS = [
  'reuters.com',
  'apnews.com',
  'npr.org',
  'bbc.com',
  'bbc.co.uk',
  'nytimes.com',
  'washingtonpost.com',
  'arstechnica.com',
  'techcrunch.com',
  'cbc.ca',
  'huffpost.com',
  'aljazeera.com',
  'pbs.org',
  'kffhealthnews.org',
  'thecentersquare.com',
  'theguardian.com',
  'wired.com',
  'engadget.com',
  'whyy.org',
  'billypenn.com',
  'gothamist.com',
  'lapublicpress.org',
  'blockclubchicago.org',
  'kqed.org',
  'wtop.com',
  'kjzz.org',
  'kpbs.org',
  'calmatters.org',
  'texastribune.org',
  'tpr.org',
  'wdet.org',
  'mprnews.org',
  'thenevadaindependent.com',
  'wpln.org',
  'signalcleveland.org',
  'thelensnola.org',
  'wwno.org',
  'wfyi.org',
  'wosu.org',
  'wlrn.org',
  'wuwm.com',
  'wfae.org',
  'kcur.org',
  'wgbh.org',
  'commonwealthbeacon.org',
  'wbur.org',
  'roughdraftatlanta.com',
  'capitalbnews.org',
  'seattletimes.com',
  'knkx.org',
  'denverite.com',
  'cpr.org',
  'coloradonewsline.com',
  'publicsource.org',
  'wesanews.org',
  'thebanner.com',
  'wypr.org',
  'wvxu.org',
  'wusf.org',
  'cfpublic.org',
  'orlandoweekly.com',
  'btpm.org',
  'opb.org',
  'abridged.org',
  'stlpr.org',
  'kuer.org',
  'mlk50.com',
  'tennesseelookout.com',
  'freepressokc.com',
  'kosu.org',
  'jaxtoday.org',
  'wunc.org',
  'indyweek.com',
] as const;

export const CACHE_CONFIG = {
  NEWS_KEY: '@lightbulb_news_cache',
  // Two independent prefixes (§15.3/§15.6): fact is cached per-article only
  // and shared by every reader; relevance is cached per-article-per-bucket.
  FACT_PREFIX: '@lightbulb_fact_',
  RELEVANCE_PREFIX: '@lightbulb_relevance_',
  SIDES_PREFIX: '@lightbulb_sides_',
  INDEX_KEY: '@lightbulb_cache_index',
  NEWS_DURATION: 5 * 60 * 1000, // 5 minutes
  EXPLANATION_EXPIRY_DAYS: 7,
  FLAGS_KEY: '@lightbulb_feature_flags',
  FLAGS_DURATION: 15 * 60 * 1000, // 15 minutes
} as const;

export const DEFAULT_FILTER_CONFIG = {
  requireExternalLink: true,
  requireNewsDomain: true,
  minScore: 10,
} as const;

export const DISABLED_BY_DEFAULT_SOURCES = ['TechCrunch'] as const;
