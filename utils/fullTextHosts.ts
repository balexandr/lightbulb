// Outlets whose robots.txt allows AI to read their articles, so Illuminate
// can work from the full story instead of the feed's short summary.
// Checked 2026-12-09: none of these block ClaudeBot/anthropic-ai or every
// agent. Local public-radio and nonprofit newsrooms; big national outlets
// (NYT, BBC, Guardian, Al Jazeera) block AI, so they stay summary-only.
// Re-check a site's robots.txt before adding it here. The server also
// re-reads robots.txt live (utils/articleText.ts), so a site that later
// blocks us is respected without a code change.
//
// Shared by the app (whether to send the URL at all) and the server
// (what it may fetch) - keep this file free of server-only imports.
export const FULL_TEXT_HOSTS = [
  'whyy.org', // Philadelphia
  'billypenn.com', // Philadelphia
  'kjzz.org', // Phoenix
  'kpbs.org', // San Diego
  'kqed.org', // San Francisco
  'calmatters.org', // California
  'texastribune.org', // Texas
  'tpr.org', // San Antonio
  'wdet.org', // Detroit
  'mprnews.org', // Minneapolis
  'thenevadaindependent.com', // Las Vegas
  'wpln.org', // Nashville
  'signalcleveland.org', // Cleveland
  'thelensnola.org', // New Orleans
  'wwno.org', // New Orleans
  'wfyi.org', // Indianapolis
  'wosu.org', // Columbus
  'wlrn.org', // Miami
  'wuwm.com', // Milwaukee
  'wfae.org', // Charlotte
  'kcur.org', // Kansas City
  // Checked 2026-12-10.
  'commonwealthbeacon.org', // Boston
  'wgbh.org', // Boston
  'roughdraftatlanta.com', // Atlanta
  'publicsource.org', // Pittsburgh
  'wvxu.org', // Cincinnati
  'wusf.org', // Tampa
  'cfpublic.org', // Orlando
  'btpm.org', // Buffalo
  'opb.org', // Portland
  'abridged.org', // Sacramento
  'freepressokc.com', // Oklahoma City
  'jaxtoday.org', // Jacksonville
] as const;

export function isFullTextHost(url: string): boolean {
  try {
    const { protocol, hostname } = new URL(url);
    if (protocol !== 'https:') return false;
    return FULL_TEXT_HOSTS.some(host => hostname === host || hostname.endsWith(`.${host}`));
  } catch {
    return false;
  }
}
