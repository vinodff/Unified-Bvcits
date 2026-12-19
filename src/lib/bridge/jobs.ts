import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fromRow, OPPORTUNITY_COLUMNS } from "../opportunities/records";
import { istDate } from "../opportunities/runs";
import { bridgeDb, enqueue, recordJob, setRoute, transaction } from "./db";
import { safeListing } from "./matches";
import { publishDue } from "./circulars";
import { deliverDue } from "./telegram";
import { deliverMail } from "./email";
import { syncRequestedMail } from "./notify";

/** One short trilingual message. Telegram shows the first line in notifications. */
export function reminderText(title: string, organization: string, deadline: string, applyUrl: string, now: Date) {
  const days = Math.round((Date.parse(deadline + "T00:00:00+05:30") - Date.parse(istDate(now) + "T00:00:00+05:30")) / 86_400_000);
  const when = days <= 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
  return [
    `Deadline ${when} (${deadline}): ${title} · ${organization}`,
    `గడువు ${days <= 0 ? "ఈరోజు" : days + " రోజుల్లో"} · समय सीमा ${days <= 0 ? "आज" : days + " दिन में"}`,
    `Apply: ${applyUrl}`,
  ].join("\n").slice(0, 1000);
}

export function replaceReminders(rows: Record<string,unknown>[], now: Date) {
  const first = istDate(now), last = istDate(new Date(now.getTime()+3*86400000));
  const db = bridgeDb();
  return transaction(() => {
    const upsert = db.prepare(`INSERT INTO bridge_alerts (id,title,organization,deadline,apply_url,created,cutoff)
      VALUES (?,?,?,?,?,?,?) ON CONFLICT (id) DO UPDATE SET title=excluded.title,organization=excluded.organization,
      deadline=excluded.deadline,apply_url=excluded.apply_url,cutoff=excluded.cutoff`);
    const open = new Set<string>();
    const known = new Set(db.prepare("SELECT id FROM bridge_alerts").all().map(row => String(row.id)));
    for (const row of rows) {
      const item = fromRow(row);
      if (!item || row.retired_at || item.status !== "verified" || !item.deadline ||
        item.deadline < first || item.deadline > last ||
        (item.closesAt && Date.parse(item.closesAt) <= now.getTime()) ||
        !safeListing(item.applyUrl) || row.last_check_result === "gone" || row.last_check_result === "expired") continue;
      if (!known.has(item.id) && !open.has(item.id)) {
        // R2: a reminder goes out once per listing and deadline, to the students channel.
        const key = `reminder:${item.id}:${item.deadline}`;
        setRoute(key, "ALL");
        enqueue(key, reminderText(item.title, item.organization, item.deadline, item.applyUrl, now));
      }
      open.add(item.id);
      upsert.run(item.id,item.title,item.organization,item.deadline,item.applyUrl,now.toISOString(),
        item.closesAt ? new Date(item.closesAt).toISOString() : null);
    }
    const remove = db.prepare("DELETE FROM bridge_alerts WHERE id=?");
    for (const row of db.prepare("SELECT id FROM bridge_alerts").all()) {
      if (!open.has(String(row.id))) remove.run(row.id);
    }
    recordJob("alerts",String(open.size),now);
    return open.size;
  });
}

export async function syncReminders(client: SupabaseClient, now = new Date()) {
  const rows: Record<string,unknown>[] = [];
  const end = istDate(new Date(now.getTime()+3*86400000));
  for (let start = 0; ; start += 500) {
    const {data,error} = await client.from("opportunities").select(`${OPPORTUNITY_COLUMNS}, last_check_result`)
      .eq("status","verified").is("retired_at",null).gte("deadline",istDate(now)).lte("deadline",end)
      .order("id").range(start,start+499).abortSignal(AbortSignal.timeout(7500));
    if (error || !data) {
      recordJob("alerts","error",now);
      throw new Error("Reminder source unavailable");
    }
    rows.push(...data);
    if (data.length < 500) break;
  }
  return replaceReminders(rows,now);
}

export async function runQueue(now = new Date(), client?: SupabaseClient) {
  const count = publishDue(now);
  const delivered = await deliverDue(now);
  // Resolve recipients after publication, independently of the opportunity
  // sweep. Even a directory outage must not block existing mail or Telegram.
  let queuedMail = 0;
  if (client) {
    try {
      queuedMail = await syncRequestedMail(client, now);
      recordJob("publication-mail", "ok", now);
    } catch {
      console.error("Could not queue publication emails. Retrying on the next scheduler tick.");
      recordJob("publication-mail", "error", now);
    }
  }
  const mailed = await deliverMail(now);
  recordJob("queue",String(delivered),now);
  return { published:count, delivered, mailed, queuedMail };
}
