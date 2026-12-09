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
  score?: number;
  commentCount?: number;
}

export interface FilterConfig {
  requireExternalLink?: boolean;
  requireNewsDomain?: boolean;
  deprioritizeOneLiners?: boolean;
  minScore?: number;
}

// Preference-independent: what happened. Same for every reader - cached
// per-article only (see cacheService). Source credibility used to be a
// second AI-generated field here, regenerated per article at temperature
// 0.7 so the same outlet got slightly different wording call to call -
// replaced with the static, dated SourceTrustInfo checklist from
// constants/newsConfig.ts (§17.2), rendered directly in IlluminateModal
// instead of asked of the model.
export interface FactLayer {
  summary: string;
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
}

// What the modal actually renders - assembled client-side from the two
// layers above (see aiService.explainNews). Same flat shape as before the
// fact/relevance split, so IlluminateModal didn't need to change.
export interface AIExplanation extends FactLayer, RelevanceLayer {}