export const CB_OPP_KINDS = ["internship", "hackathon", "competition", "job", "scholarship", "workshop"] as const;
export type CbOppKind = (typeof CB_OPP_KINDS)[number];

export const FEED_IDS = ["unstop", "devpost", "rss", "curated"] as const;
export type FeedId = (typeof FEED_IDS)[number];

export interface FeedItem {
  source: FeedId;
  externalId: string;
  title: string;
  organization: string;
  kind: CbOppKind;
  description: string;
  skills: string[];
  location: string | null;
  mode: "online" | "offline" | "hybrid" | null;
  eligibility: string | null;
  /** Study years allowed (1-4). Empty = any year. */
  years: number[];
  /** Branch codes allowed (CSE, ECE...). Empty = any branch. */
  branches: string[];
  /** YYYY-MM-DD, or null when the source gives none. */
  deadline: string | null;
  applyUrl: string;
  /** True for the bundled sample sheet — shown with a "Sample" badge, never passed off as live. */
  isSample: boolean;
}

export interface CbOpportunity extends FeedItem {
  id: string;
  fetchedAt: string | null;
}

/** What the matcher needs to know about a student. */
export interface MatchProfile {
  id?: string;
  department: string | null;
  studyYear: number | null;
  skills: string[];
  interests: string[];
}

export interface FeedDeps {
  fetch: typeof fetch;
  now: Date;
}

export interface FeedAdapter {
  id: FeedId;
  label: string;
  /** Whether this feed should run in the current configuration. */
  enabled(): boolean;
  pull(deps: FeedDeps): Promise<FeedItem[]>;
}
