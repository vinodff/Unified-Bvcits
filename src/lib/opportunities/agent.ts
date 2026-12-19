import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { type collectDiscovery, type DiscoverySummary, runDiscovery } from "./discover";
import { runRefresh } from "./refresh";
import { finishRun, startRun, type RunTrigger } from "./runs";

/** The scheduler and the authenticated admin route use the same ledger. */
export async function runOpportunityAgent(
  supabase: SupabaseClient,
  options: {
    trigger: RunTrigger;
    triggeredBy?: string | null;
    force?: boolean;
    collect?: typeof collectDiscovery;
  }
) {
  const now = new Date();
  const { run, reused } = await startRun(supabase, { ...options, now });
  if (reused) return { ok: true, reused: true, run } as const;

  let discovery: DiscoverySummary | null = null;
  let failure: string | null = null;
  try {
    discovery = await runDiscovery(supabase, { runId: run.id, now, collect: options.collect });
  } catch (error) {
    // Even on a discovery outage we can still check previously published links.
    failure = (error as Error).message;
  }
  const counts = {
    pages_searched: discovery?.pagesSearched ?? 0,
    extracted: discovery?.extracted ?? 0,
    verified: discovery?.verified ?? 0,
    pending: discovery?.pending ?? 0,
    rejected: discovery?.rejected ?? 0,
    duplicates: discovery?.duplicates ?? 0,
  };
  const details = {
    startedAt: run.startedAt,
    sources: discovery?.sources ?? [],
    model: discovery?.model ?? null,
  };

  let refresh;
  try {
    refresh = await runRefresh(supabase, { now });
  } catch (error) {
    await finishRun(supabase, run.id, {
      ...details, status: "failed", counts, error: [failure, (error as Error).message].filter(Boolean).join(" · "),
    });
    throw error;
  }

  const unsaved = refresh.outcomes.filter(o => o.saveFailed).length;
  const warning = [
    failure, ...(discovery?.warnings ?? []),
    unsaved ? `Could not save ${unsaved} link checks` : null,
    discovery && !discovery.verified ? "No listings passed verification" : null,
  ].filter(Boolean).join(" · ");
  const { rechecked, retired } = refresh;
  await finishRun(supabase, run.id, {
    ...details,
    status: warning ? "partial" : "success",
    counts: { ...counts, rechecked, retired },
    error: warning || null,
  });
  return {
    ok: Boolean(discovery?.verified) && !unsaved, reused: false, runId: run.id,
    discovery, warning, rechecked, retired,
    retirements: refresh.outcomes.filter(o => o.retired)
      .map(o => ({ title: o.title, url: o.applyUrl, evidence: o.evidence })),
  } as const;
}
