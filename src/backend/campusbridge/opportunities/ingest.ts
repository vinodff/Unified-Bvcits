// Pulls every enabled feed, normalises, de-duplicates and upserts into
// cb_opportunities. Each feed runs independently and gets a row in
// cb_feed_runs, so one broken source shows up as "failed" in Feed Health
// instead of taking the others down.

import type { Db } from "../db";
import { iso } from "../db";
import { log } from "../redact";
import { curatedFeed } from "./feeds/curated";
import { devpostFeed } from "./feeds/devpost";
import { rssFeed } from "./feeds/rss";
import { unstopFeed } from "./feeds/unstop";
import type { CbOpportunity, FeedAdapter, FeedId, FeedItem } from "./types";

export const FEEDS: FeedAdapter[] = [unstopFeed, devpostFeed, rssFeed, curatedFeed];

export interface FeedRunSummary {
  source: FeedId;
  label: string;
  status: "ok" | "failed" | "disabled";
  fetched: number;
  upserted: number;
  error?: string;
}

export async function upsertItems(db: Db, items: FeedItem[]): Promise<number> {
  let n = 0;
  for (const it of items) {
    await db.query(
      `insert into cb_opportunities
         (source, external_id, title, organization, kind, description, skills, location, mode, eligibility, years, branches, deadline, apply_url, is_sample, fetched_at)
       values ($1,$2,$3,$4,$5,$6,$7::text[],$8,$9,$10,$11::int[],$12::text[],$13::date,$14,$15, now())
       on conflict (source, external_id) do update set
         title = excluded.title, organization = excluded.organization, kind = excluded.kind,
         description = excluded.description, skills = excluded.skills, location = excluded.location,
         mode = excluded.mode, eligibility = excluded.eligibility, years = excluded.years,
         branches = excluded.branches, deadline = excluded.deadline, apply_url = excluded.apply_url,
         is_sample = excluded.is_sample, fetched_at = now()`,
      [
        it.source, it.externalId, it.title.slice(0, 300), it.organization.slice(0, 200), it.kind, it.description.slice(0, 2000),
        it.skills, it.location, it.mode, it.eligibility, it.years, it.branches, it.deadline, it.applyUrl, it.isSample,
      ],
    );
    n++;
  }
  return n;
}

export async function runFeeds(
  db: Db,
  opts: { fetch?: typeof fetch; now?: Date; only?: FeedId[]; feeds?: FeedAdapter[] } = {},
): Promise<FeedRunSummary[]> {
  const now = opts.now ?? new Date();
  const fetchImpl = opts.fetch ?? fetch;
  const summaries: FeedRunSummary[] = [];

  for (const feed of opts.feeds ?? FEEDS) {
    if (opts.only && !opts.only.includes(feed.id)) continue;
    if (!feed.enabled()) {
      summaries.push({ source: feed.id, label: feed.label, status: "disabled", fetched: 0, upserted: 0 });
      continue;
    }
    const run = await db.query<{ id: number }>("insert into cb_feed_runs (source, status) values ($1, 'running') returning id", [feed.id]);
    try {
      const items = await feed.pull({ fetch: fetchImpl, now });
      const unique = [...new Map(items.map((i) => [`${i.source}:${i.externalId}`, i])).values()];
      const upserted = await upsertItems(db, unique);
      await db.query("update cb_feed_runs set status='ok', finished_at=now(), fetched=$2, upserted=$3 where id=$1", [run[0].id, items.length, upserted]);
      summaries.push({ source: feed.id, label: feed.label, status: "ok", fetched: items.length, upserted });
    } catch (err) {
      const message = err instanceof Error ? (err.name === "AbortError" ? "timeout" : err.message) : String(err);
      await db.query("update cb_feed_runs set status='failed', finished_at=now(), error=$2 where id=$1", [run[0].id, message.slice(0, 300)]);
      log.warn(`feed ${feed.id} failed`, { message });
      summaries.push({ source: feed.id, label: feed.label, status: "failed", fetched: 0, upserted: 0, error: message });
    }
  }
  return summaries;
}

export async function feedHealth(db: Db) {
  const rows = await db.query<Record<string, unknown>>(
    `select distinct on (source) source, started_at, finished_at, status, fetched, upserted, error
       from cb_feed_runs order by source, started_at desc`,
  );
  const counts = await db.query<{ source: string; n: number }>("select source, count(*)::int as n from cb_opportunities group by source");
  return FEEDS.map((f) => {
    const r = rows.find((x) => x.source === f.id);
    return {
      source: f.id,
      label: f.label,
      enabled: f.enabled(),
      lastRunAt: r ? iso(r.started_at) : null,
      lastStatus: r ? String(r.status) : "never",
      lastFetched: r ? Number(r.fetched) : 0,
      lastError: (r?.error as string) ?? null,
      stored: Number(counts.find((c) => c.source === f.id)?.n ?? 0),
    };
  });
}

export function toOpportunity(r: Record<string, unknown>): CbOpportunity {
  return {
    id: String(r.id),
    source: r.source as FeedId,
    externalId: String(r.external_id),
    title: String(r.title),
    organization: String(r.organization),
    kind: r.kind as CbOpportunity["kind"],
    description: String(r.description ?? ""),
    skills: (r.skills as string[]) ?? [],
    location: (r.location as string) ?? null,
    mode: (r.mode as CbOpportunity["mode"]) ?? null,
    eligibility: (r.eligibility as string) ?? null,
    years: ((r.years as number[]) ?? []).map(Number),
    branches: (r.branches as string[]) ?? [],
    deadline: (r.deadline_text as string) ?? null,
    applyUrl: String(r.apply_url),
    isSample: Boolean(r.is_sample),
    fetchedAt: iso(r.fetched_at),
  };
}

/** Open opportunities only — anything past its deadline is never shown or matched. */
export async function listOpenOpportunities(db: Db, todayIso: string): Promise<CbOpportunity[]> {
  const rows = await db.query<Record<string, unknown>>(
    `select *, deadline::text as deadline_text from cb_opportunities
      where deadline is null or deadline >= $1::date
      order by deadline nulls last limit 2000`,
    [todayIso],
  );
  return rows.map(toOpportunity);
}
