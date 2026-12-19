import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * The agent's run ledger.
 *
 * Every sweep opens a row before it does any work and closes it afterwards.
 * Opening first is the point: the blog pipeline's rule that "a crash mid-run
 * leaves a visible failed post rather than nothing at all" applies here too —
 * a run that dies halfway should be legible as a failure in the console, not
 * vanish as though the agent never woke up.
 *
 * All access is service-role: `opportunity_runs` has RLS enabled with no
 * policies (0012_opportunity_agent.sql), so the capability check on the caller
 * is the real boundary.
 */

export type RunTrigger = "cron" | "manual";
export type RunStatus = "running" | "success" | "partial" | "failed";

/** One entry in a run's `sources` array — the evidence behind "real sources". */
export interface RunSource {
  host: string;
  plan?: string;
  results: number;
  kept: number;
}

export interface RunCounts {
  pages_searched?: number;
  extracted?: number;
  verified?: number;
  pending?: number;
  rejected?: number;
  duplicates?: number;
  rechecked?: number;
  retired?: number;
}

export interface OpportunityRun {
  id: string;
  status: RunStatus;
  trigger: RunTrigger;
  runDate: string;
  startedAt: string;
  finishedAt: string | null;
  durationMs: number | null;
  pagesSearched: number;
  extracted: number;
  verified: number;
  pending: number;
  rejected: number;
  duplicates: number;
  rechecked: number;
  retired: number;
  sources: RunSource[];
  error: string | null;
}

/** The IST calendar day a run belongs to. Shared with the blog agent's batching. */
export function istDate(at: Date = new Date()): string {
  return new Date(at.getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function toRun(row: Record<string, unknown>): OpportunityRun {
  const num = (value: unknown): number => (typeof value === "number" ? value : 0);
  return {
    id: String(row.id),
    status: (row.status as RunStatus) ?? "running",
    trigger: (row.trigger as RunTrigger) ?? "cron",
    runDate: String(row.run_date ?? ""),
    startedAt: String(row.started_at ?? ""),
    finishedAt: typeof row.finished_at === "string" ? row.finished_at : null,
    durationMs: typeof row.duration_ms === "number" ? row.duration_ms : null,
    pagesSearched: num(row.pages_searched),
    extracted: num(row.extracted),
    verified: num(row.verified),
    pending: num(row.pending),
    rejected: num(row.rejected),
    duplicates: num(row.duplicates),
    rechecked: num(row.rechecked),
    retired: num(row.retired),
    sources: Array.isArray(row.sources) ? (row.sources as RunSource[]) : [],
    error: typeof row.error === "string" ? row.error : null,
  };
}

export interface StartRunResult {
  run: OpportunityRun;
  /** True when today's run already existed and was returned instead of a new one. */
  reused: boolean;
}

/**
 * Open a run for today, or hand back the one that already exists.
 *
 * `(run_date, trigger)` is unique, so a cron retry after a timeout — or an
 * admin double-clicking "Run now" — cannot start a second sweep and spend the
 * quota twice. `force` is what the button sends when a refresh is genuinely
 * wanted on a day that already ran.
 */
export async function startRun(
  supabase: SupabaseClient,
  options: { trigger: RunTrigger; triggeredBy?: string | null; force?: boolean; now?: Date }
): Promise<StartRunResult> {
  const now = options.now ?? new Date();
  const runDate = istDate(now);

  const findRun = () => supabase
    .from("opportunity_runs")
    .select("*")
    .eq("run_date", runDate)
    .eq("trigger", options.trigger)
    .maybeSingle();
  const { data: existing, error: readError } = await findRun();
  if (readError) throw new Error(`Could not read today's run: ${readError.message}`);
  const concurrentRun = async () => {
    const { data, error } = await findRun();
    if (!data || error) throw new Error("Unable to load the concurrent run.");
    return { run: toRun(data), reused: true };
  };

  if (existing) {
    // A run left `running` by a crashed invocation must not block today
    // forever — reopen it rather than refusing to work.
    const running = existing.status === "running";
    const active = running && now.getTime() - Date.parse(existing.started_at) < 6 * 60_000;
    if (active || (!options.force && existing.status === "success")) {
      return { run: toRun(existing), reused: true };
    }

    const { data: reopened, error } = await supabase
      .from("opportunity_runs")
      .update({
        status: "running",
        started_at: now.toISOString(),
        triggered_by: options.triggeredBy ?? null,
        finished_at: null,
        duration_ms: null,
        error: null,
      })
      .eq("id", existing.id)
      .eq("started_at", existing.started_at)
      .eq("status", existing.status)
      .select("*")
      .maybeSingle();

    if (error) throw new Error(`Could not reopen today's run: ${error.message}`);
    if (!reopened) return concurrentRun();
    return { run: toRun(reopened), reused: false };
  }

  const { data, error } = await supabase
    .from("opportunity_runs")
    .insert({
      trigger: options.trigger,
      triggered_by: options.triggeredBy ?? null,
      run_date: runDate,
      started_at: now.toISOString(),
      status: "running",
    })
    .select("*")
    .single();

  if (error?.code === "23505") return concurrentRun();
  if (error) throw new Error(`Could not open a run: ${error.message}`);
  return { run: toRun(data), reused: false };
}

/** Close a run, recording its counts, duration and any error. */
export async function finishRun(
  supabase: SupabaseClient,
  runId: string,
  outcome: {
    status: RunStatus;
    startedAt: string;
    counts?: RunCounts;
    sources?: RunSource[];
    error?: string | null;
    model?: string | null;
  }
): Promise<void> {
  const finishedAt = new Date();
  const patch: Record<string, unknown> = {
    status: outcome.status,
    finished_at: finishedAt.toISOString(),
    duration_ms: Math.max(0, finishedAt.getTime() - new Date(outcome.startedAt).getTime()),
    ...(outcome.counts ?? {}),
  };
  if (outcome.sources) patch.sources = outcome.sources;
  if (outcome.error !== undefined) patch.error = outcome.error;
  if (outcome.model !== undefined) patch.model = outcome.model;

  const { error } = await supabase.from("opportunity_runs").update(patch)
    .eq("id", runId).eq("started_at", outcome.startedAt).select("id").single();
  if (error) throw new Error(`Could not close the opportunity run: ${error.message}`);
}

export async function listRuns(supabase: SupabaseClient, limit = 30): Promise<OpportunityRun[]> {
  const { data, error } = await supabase
    .from("opportunity_runs")
    .select("*")
    .order("started_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error(`Could not load runs: ${error.message}`);
  return (data ?? []).map(toRun);
}

export interface DailyStat {
  day: string;
  discovered: number;
  verified: number;
  retired: number;
  runs: number;
  avgDurationMs: number | null;
  rechecked: number;
}

export async function listDailyStats(supabase: SupabaseClient, days = 7): Promise<DailyStat[]> {
  // Bucket by IST calendar day here rather than reading opportunity_daily_stats.
  // That view groups on the database's UTC current_date, so from midnight to
  // 05:30 IST the console filed today's runs under "Yesterday" and showed
  // "Found today: 0" next to a list of listings found today.
  const dayList = Array.from({ length: days }, (_, i) => istDate(new Date(Date.now() - i * 86_400_000)));
  const since = `${dayList[dayList.length - 1]}T00:00:00+05:30`;
  const [found, retired, runs] = await Promise.all([
    supabase.from("opportunities").select("discovered_at, status").gte("discovered_at", since),
    supabase.from("opportunities").select("retired_at").gte("retired_at", since),
    supabase.from("opportunity_runs").select("run_date, duration_ms, rechecked").gte("run_date", dayList[dayList.length - 1]),
  ]);
  const error = found.error ?? retired.error ?? runs.error;
  if (error) throw new Error(`Could not load daily stats: ${error.message}`);

  const stats = new Map<string, DailyStat & { durations: number[] }>(dayList.map(day => [day, {
    day, discovered: 0, verified: 0, retired: 0, runs: 0, avgDurationMs: null, rechecked: 0, durations: [],
  }]));
  const bucket = (at: unknown) => (typeof at === "string" && !Number.isNaN(Date.parse(at)) ? stats.get(istDate(new Date(at))) : undefined);
  for (const row of found.data ?? []) {
    const day = bucket(row.discovered_at);
    if (!day) continue;
    day.discovered++;
    if (row.status === "verified") day.verified++;
  }
  for (const row of retired.data ?? []) {
    const day = bucket(row.retired_at);
    if (day) day.retired++;
  }
  for (const row of runs.data ?? []) {
    const day = stats.get(String(row.run_date));
    if (!day) continue;
    day.runs++;
    day.rechecked += Number(row.rechecked ?? 0);
    if (typeof row.duration_ms === "number") day.durations.push(row.duration_ms);
  }
  return dayList.map(key => {
    const { durations, ...day } = stats.get(key)!;
    return { ...day, avgDurationMs: durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : null };
  });
}
