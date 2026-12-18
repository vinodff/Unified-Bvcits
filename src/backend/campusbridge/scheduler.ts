// The CampusBridge scheduler: one idempotent "tick" that
//   1. publishes every approved circular whose scheduled time has come (R1.3)
//   2. sends 3-day deadline reminders (R2.3)
//   3. refreshes the opportunity feeds once a day (R2.1)
//
// It is driven three ways, all calling the same function:
//   • in-process every 20 s, started from src/instrumentation.ts (dev, docker, `next start`)
//   • POST /api/cb/scheduler/tick with CRON_SECRET (Vercel cron / external cron)
//   • the admin "Run scheduler now" button
// Every step is safe to run concurrently or twice: publishing claims rows with a
// conditional UPDATE and reminders are de-duplicated by a unique key.

import { publishDue, type PublishDeps } from "./circulars/service";
import type { Db } from "./db";
import { runFeeds } from "./opportunities/ingest";
import { runDeadlineReminders } from "./opportunities/service";
import { log } from "./redact";

export interface TickResult {
  at: string;
  published: string[];
  reminders: number;
  feeds: "skipped" | "ran";
  ms: number;
}

const FEED_INTERVAL_MS = 24 * 60 * 60 * 1000;

interface SchedGlobal {
  __cbTicking?: boolean;
  __cbTimer?: ReturnType<typeof setInterval>;
}
const g = globalThis as unknown as SchedGlobal;

export async function runSchedulerTick(
  db: Db,
  now = new Date(),
  opts: { publish?: PublishDeps; refreshFeeds?: boolean } = {},
): Promise<TickResult> {
  const started = Date.now();
  const published = await publishDue(db, now, opts.publish);
  const reminders = await runDeadlineReminders(db, now);

  let feeds: TickResult["feeds"] = "skipped";
  const auto = process.env.CB_FEEDS_AUTO === "1";
  if (opts.refreshFeeds || auto) {
    const last = await db.query<{ started_at: Date | string }>("select max(started_at) as started_at from cb_feed_runs");
    const lastAt = last[0]?.started_at ? new Date(last[0].started_at).getTime() : 0;
    if (opts.refreshFeeds || now.getTime() - lastAt > FEED_INTERVAL_MS) {
      await runFeeds(db, { now });
      feeds = "ran";
    }
  }

  return { at: now.toISOString(), published, reminders, feeds, ms: Date.now() - started };
}

/** Starts the in-process interval once per server process. */
export function startBackgroundScheduler(getDb: () => Promise<Db>, intervalMs: number): void {
  if (g.__cbTimer) return;
  g.__cbTimer = setInterval(async () => {
    if (g.__cbTicking) return; // never overlap ticks
    g.__cbTicking = true;
    try {
      const db = await getDb();
      const r = await runSchedulerTick(db);
      if (r.published.length || r.reminders) log.info("scheduler tick", r);
    } catch (err) {
      log.error("scheduler tick failed", { message: err instanceof Error ? err.message : String(err) });
    } finally {
      g.__cbTicking = false;
    }
  }, intervalMs);
  // Do not keep a process alive just for the scheduler (scripts, tests).
  g.__cbTimer.unref?.();
  log.info(`background scheduler started (every ${Math.round(intervalMs / 1000)} s)`);
}
