import "server-only";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { bridgeDb } from "../bridge/db";
import { rankedMatches } from "../bridge/matches";
import { OPPORTUNITY_COLUMNS } from "./records";
import { uuid } from "../../shared/opportunities/application";

export function localDesktop(host: string | null) {
  // Playwright runs on the host computer. Never launch it on a deployed server.
  return process.env.NODE_ENV === "development" &&
    process.env.NEXT_PUBLIC_SUPABASE_URL === "http://127.0.0.1:54321" &&
    (host === "localhost:3011" || host === "127.0.0.1:3011");
}

function applicationKey(student: string, url: string) {
  return createHash("sha256").update(student + "/" + url).digest("hex");
}

export async function applicationListing(client: SupabaseClient, id: string, student: string) {
  if (!uuid.test(id)) return null;
  const [listing, tracker] = await Promise.all([
    client.from("opportunities").select(`${OPPORTUNITY_COLUMNS},last_check_result,retired_at`)
      .eq("id", id).in("kind", ["job", "internship"]).eq("status", "verified").is("retired_at", null).maybeSingle(),
    client.from("opportunity_saves").select("status").eq("user_id", student).eq("opportunity_id", id).maybeSingle(),
  ]);
  if (listing.error || tracker.error) throw new Error("Unable to verify listing");
  if (!listing.data) return null;
  const current = rankedMatches([listing.data], { department: null }, new Date())[0];
  if (!current) return null;
  const opportunity = current.opportunity;
  const tracked = !!tracker.data && tracker.data.status !== "saved";
  const key = applicationKey(student, opportunity.applyUrl);
  return { opportunity, tracked, key };
}

type Attempt = "busy" | "manual" | "unknown" | "submitted";
export type ApplicationStatus = Attempt | "ready";

// Keep only an opaque per-student posting key and its outcome. A lost response
// must not cause another application, even after the dev server restarts.
function store() {
  const db = bridgeDb();
  db.exec(`CREATE TABLE IF NOT EXISTS bridge_applications (
    key TEXT PRIMARY KEY, status TEXT NOT NULL, started INTEGER NOT NULL
  )`);
  return db;
}

export function attemptedUrls(student: string, urls: string[]) {
  const byKey = new Map(urls.map(url => [applicationKey(student, url), url]));
  const attempts = new Set<string>();
  if (!byKey.size) return attempts;
  const params = Array.from(byKey.keys());
  const rows = store().prepare(`SELECT key FROM bridge_applications WHERE key IN (${params.map(() => "?").join(",")})`).all(...params);
  for (const row of rows) {
    const url = byKey.get(String(row.key));
    if (url) attempts.add(url);
  }
  return attempts;
}

export function applicationStatus(key: string, now = Date.now()): ApplicationStatus {
  const db = store();
  db.prepare("UPDATE bridge_applications SET status='unknown' WHERE key=? AND status='busy' AND started < ?")
    .run(key, now - 5 * 60_000);
  const row = db.prepare("SELECT status FROM bridge_applications WHERE key=?").get(key);
  return row ? row.status as Attempt : "ready";
}

export function beginApplication(key: string, now = Date.now()) {
  return store().prepare("INSERT OR IGNORE INTO bridge_applications(key,status,started) VALUES (?,'busy',?)")
    .run(key, now).changes === 1;
}

export function finishApplication(key: string, result: Exclude<Attempt, "busy"> | "unavailable") {
  if (result === "unavailable") {
    store().prepare("DELETE FROM bridge_applications WHERE key=? AND status='busy'").run(key);
  } else {
    store().prepare("UPDATE bridge_applications SET status=? WHERE key=? AND status='busy'").run(result, key);
  }
}

export function resetApplication(key: string) {
  store().prepare("DELETE FROM bridge_applications WHERE key=? AND status IN ('unknown','manual')").run(key);
  return applicationStatus(key);
}

export function confirmApplication(key: string) {
  store().prepare(`INSERT INTO bridge_applications(key,status,started) VALUES (?,'submitted',?)
    ON CONFLICT(key) DO UPDATE SET status='submitted' WHERE status!='busy'`).run(key, Date.now());
  return applicationStatus(key);
}

// Never overwrite a shortlist, rejection or offer that arrived in another tab.
export async function trackApplication(client: SupabaseClient, student: string, id: string) {
  const record = { user_id: student, opportunity_id: id, status: "applied" };
  const insert = await client.from("opportunity_saves").upsert(record, {
    onConflict: "user_id,opportunity_id", ignoreDuplicates: true,
  });
  if (insert.error) return false;
  const update = await client.from("opportunity_saves").update({ status: "applied" })
    .eq("user_id", student).eq("opportunity_id", id).eq("status", "saved");
  return !update.error;
}
