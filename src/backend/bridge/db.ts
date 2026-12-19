import "server-only";
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { BridgeActor } from "../../shared/bridge/shared";

// One file per Supabase project. The loopback demo and the primary login
// must never share circulars, audit entries, rate limits or channel deliveries.
let db: DatabaseSync | undefined;

export function bridgeDb(): DatabaseSync {
  if (db) return db;
  const dir = join(process.cwd(), ".data", "campusbridge");
  const testing = process.env.NODE_ENV === "test";
  if (!testing) mkdirSync(dir, { recursive: true, mode: 0o700 });
  const project = createHash("sha256").update(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "local").digest("hex").slice(0, 20);
  const connection = new DatabaseSync(testing ? ":memory:" : join(dir, project + ".sqlite"));
  connection.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS bridge_audit (
      id INTEGER PRIMARY KEY, actor_id TEXT, actor TEXT NOT NULL, role TEXT NOT NULL,
      action TEXT NOT NULL, target TEXT NOT NULL, detail TEXT NOT NULL, created TEXT NOT NULL
    );
    CREATE TRIGGER IF NOT EXISTS bridge_audit_lock_update BEFORE UPDATE ON bridge_audit
      BEGIN SELECT RAISE(ABORT, 'Audit entries are immutable'); END;
    CREATE TRIGGER IF NOT EXISTS bridge_audit_lock_delete BEFORE DELETE ON bridge_audit
      BEGIN SELECT RAISE(ABORT, 'Audit entries are immutable'); END;
    CREATE TABLE IF NOT EXISTS bridge_outbox (
      key TEXT PRIMARY KEY, message TEXT NOT NULL, created TEXT NOT NULL,
      delivered TEXT, channel TEXT, attempts INTEGER NOT NULL DEFAULT 0, next_try INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS bridge_routes (
      key TEXT PRIMARY KEY, channel TEXT NOT NULL, department TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS bridge_limits (
      key TEXT PRIMARY KEY, resets INTEGER NOT NULL, hits INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS bridge_alerts (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, organization TEXT NOT NULL,
      deadline TEXT NOT NULL, apply_url TEXT NOT NULL, created TEXT NOT NULL, cutoff TEXT
    );
    CREATE TABLE IF NOT EXISTS bridge_jobs (
      job TEXT PRIMARY KEY, ran_at TEXT NOT NULL, summary TEXT NOT NULL
    );
  `);
  db = connection;
  return db;
}

// Callbacks are synchronous. Never hold a SQLite write lock over network I/O.
export function transaction<T>(fn: () => T): T {
  const db = bridgeDb();
  if (db.isTransaction) return fn();
  db.exec("BEGIN IMMEDIATE");
  try {
    const value = fn();
    if (value instanceof Promise) throw new Error("Expected synchronous transaction");
    db.exec("COMMIT");
    return value;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function audit(actor: BridgeActor | null, action: string, target: string, detail = ""): void {
  bridgeDb().prepare(`INSERT INTO bridge_audit (actor_id,actor,role,action,target,detail,created)
    VALUES(?,?,?,?,?,?,?)`).run(actor?.id ?? null, actor ? actor.name.slice(0, 80) : "CampusBridge", actor?.role ?? "system",
      action.slice(0, 90), target.slice(0, 120), detail.slice(0, 350), new Date().toISOString());
}

// Bind delivery intent at scheduling time. Switching modes cannot upgrade
// queued demo messages or discard retries from a live channel.
export function setRoute(key: string, department: string) {
  const channel = process.env.CAMPUS_TELEGRAM_MODE === "live" ? "telegram" : "sandbox";
  bridgeDb().prepare(`INSERT INTO bridge_routes(key,channel,department) VALUES (?,?,?)
    ON CONFLICT(key) DO UPDATE SET channel=excluded.channel,department=excluded.department`)
    .run(key,channel,department);
}

export function enqueue(key: string, text: string): void {
  bridgeDb().prepare("INSERT OR IGNORE INTO bridge_outbox(key,message,created) VALUES (?,?,?)")
    .run(key, text, new Date().toISOString());
}

export function withinLimit(key: string, max = 20, now = Date.now()): boolean {
  const db = bridgeDb();
  db.prepare("DELETE FROM bridge_limits WHERE resets <= ?").run(now);
  const result = db.prepare(`INSERT INTO bridge_limits (key,resets,hits) VALUES (?,?,1)
    ON CONFLICT (key) DO UPDATE SET hits = hits + 1 RETURNING hits`).get(key, now + 60_000);
  return Number(result?.hits) <= max;
}

export function recordJob(job: string, summary: string, at = new Date()) {
  bridgeDb().prepare(`INSERT INTO bridge_jobs(job,ran_at,summary) VALUES(?,?,?)
    ON CONFLICT(job) DO UPDATE SET ran_at = excluded.ran_at, summary = excluded.summary`)
    .run(job, at.toISOString(), summary);
}
