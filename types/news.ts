export interface NewsSource {
  name: string;
  icon?: string;
  type: 'rss' | 'reddit';
}

export interface NewsItem {
  id: string;
  title: string;
  url: string;
  source: NewsSource;
  publishedAt: Date;
  imageUrl?: string;
  domain?: string;
  // The feed's own short summary of the story (plain text, capped - see
  // rssParser). Gives Illuminate more than the headline to work from.
  description?: string;
  // The story itself, where the feed carries it and the outlet allows AI
  // (RSSFeedConfig.fullStory). Only for the AI to explain: never shown.
  story?: string;
  // The team a sports story is about (constants/sports.ts). Only sports
  // stories have one.
  team?: string;
  score?: number;
  commentCount?: number;
}

export interface FilterConfig {
  requireExternalLink?: boolean;
  requireNewsDomain?: boolean;
  minScore?: number;
}

// Preference-independent: what happened. Same for every reader - cached
// per-article only (see cacheService). Source credibility used to be a
// second AI-generated field here, regenerated per article at temperature
// 0.7 so the same outlet got slightly different wording call to call -
// replaced with the static, dated SourceTrustInfo checklist from
// constants/newsConfig.ts (§17.2), rendered directly in IlluminateModal
// instead of asked of the model.
// What the summary was written from. Set by the server, not the model.
// Missing (older cache entries) means 'summary'.
export type FactBasis = 'article' | 'summary' | 'headline';

// Something an ordinary reader can do by a certain day. `date` is
// YYYY-MM-DD.
export interface Deadline {
  date: string;
  action: string;
}

export interface FactLayer {
  summary: string;
  basis?: FactBasis;
  // How many outlets' headlines/summaries it was built from, when more
  // than one (and no full article).
  outlets?: number;
  // It can't touch any ordinary reader's life, so nobody's asked about it.
  noEffect?: true;
  // It isn't a public question anyone disagrees on, so it has no sides.
  noSides?: true;
  // Only when the story has one (utils/deadlines.ts checks it).
  deadline?: Deadline;
}

// Preference-dependent: why this matters to *this* reader and its likely
// impact, given their bucketed context - cached per-article-per-bucket
// (see cacheService). One merged field, not two - the prompt used to ask
// for "why it's relevant" and "its impact" as separate questions, but both
// answers ended up saying the same thing under two different headers in
// the UI. May honestly state the story isn't particularly relevant to the
// reader's stated bucket, rather than manufacturing an angle every time.
export interface RelevanceLayer {
  impact: string;
  // How much it touches the reader. Absent on answers cached before this
  // existed.
  level?: 'direct' | 'some' | 'none';
}

// What the modal actually renders - assembled client-side from the two
// layers above (see aiService.explainNews). Same flat shape as before the
// fact/relevance split, so IlluminateModal didn't need to change.
// "Where the sides stand" (Pro): the attributed positions in a contested
// story, same for every reader. An empty list means the story isn't a
// contested public question - not that the lookup failed.
export interface Side {
  group: string;
  position: string;
}

export interface SidesLayer {
  sides: Side[];
}

export interface AIExplanation extends FactLayer, RelevanceLayer {
  // undefined: not requested/failed; [] : not a contested story.
  sides?: Side[];
  // The reader isn't Pro, so the server withheld sides.
  sidesLocked?: boolean;
}