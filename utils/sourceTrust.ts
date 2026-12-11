import { SPORTS_FEEDS } from '@/constants/sports';
import { OutletType, RSSFeedConfig, RSS_FEEDS, SourceTrustInfo } from '@/constants/newsConfig';

// The one lookup "RSS feed config by source name" goes through - every
// caller that wants an outlet's trust/lean/localRegion data by display
// name uses this instead of its own `RSS_FEEDS.find(...)`, so a future
// change to how sources are keyed (case, aliasing, id instead of name)
// only has to happen in one place.
export function findFeedConfig(sourceName: string): RSSFeedConfig | undefined {
  return RSS_FEEDS.find(feed => feed.name === sourceName) ?? SPORTS_FEEDS.find(feed => feed.name === sourceName);
}

// §17.2: turns the static SourceTrustInfo checklist (constants/newsConfig.ts)
// into display text - shared by FilterMenu.tsx and IlluminateModal.tsx
// (which replaced its old per-article AI-generated "credibility" text with
// this static signal instead) so the two surfaces never drift into
// describing the same source two different ways. Lives here, not in
// constants/newsConfig.ts, for the same reason utils/relevanceTeaser.ts
// isn't in that file either: it's display logic over that file's data, not
// data itself.
const OUTLET_TYPE_LABELS: Record<OutletType, string> = {
  'public-broadcaster': 'Public broadcaster',
  'newspaper': 'Newspaper',
  'digital-native': 'Digital-native outlet',
  'link-aggregator': 'Link aggregator',
  'team-site': "The team's own site",
  'fan-site': 'Fan site',
};

export function describeSourceTrust(trust: SourceTrustInfo): string {
  if (trust.outletType === 'link-aggregator') {
    return `${OUTLET_TYPE_LABELS[trust.outletType]} · aggregates links, no editorial process of its own`;
  }

  if (trust.outletType === 'team-site') {
    return `${OUTLET_TYPE_LABELS[trust.outletType]} · not independent of the team`;
  }

  const parts = [OUTLET_TYPE_LABELS[trust.outletType]];
  parts.push(
    trust.hasCorrectionsPolicy === null
      ? 'corrections policy not verified'
      : trust.hasCorrectionsPolicy
        ? 'corrections policy'
        : 'no published corrections policy'
  );
  parts.push(trust.bylineTransparency ? 'bylined' : 'not consistently bylined');
  return parts.join(' · ');
}
