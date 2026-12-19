import "server-only";
import { audit, bridgeDb } from "./db";

/**
 * Email notifications through Resend.
 *
 * Producers only queue rows here; the worker delivers them. Every row has a stable
 * key, so re-running a producer never sends the same announcement or reminder twice,
 * and Resend receives the same key as its Idempotency-Key.
 *
 * CAMPUS_EMAIL_MODE=live sends through Resend. Anything else keeps mail in the
 * sandbox outbox on /dashboard/channels. Like Telegram routes, the channel is fixed
 * when a row is queued, so switching modes never upgrades queued demo mail.
 */

export type MailKind = "announcement" | "circular" | "match" | "deadline" | "test";

export interface MailInput {
  key: string;
  kind: MailKind;
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface MailRow extends MailInput {
  created: string;
  channel: "resend" | "sandbox";
  delivered: string | null;
  failed: string | null;
  attempts: number;
}

const MAX_ATTEMPTS = 6;

export function mailStore() {
  const db = bridgeDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS bridge_mail (
      key TEXT PRIMARY KEY, kind TEXT NOT NULL, to_email TEXT NOT NULL,
      subject TEXT NOT NULL, text TEXT NOT NULL, html TEXT NOT NULL,
      created TEXT NOT NULL, channel TEXT NOT NULL,
      delivered TEXT, failed TEXT, provider_id TEXT,
      attempts INTEGER NOT NULL DEFAULT 0, next_try INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS bridge_mail_due ON bridge_mail(channel, delivered, failed, next_try);
    CREATE TABLE IF NOT EXISTS bridge_mail_requests (
      source TEXT NOT NULL, source_id TEXT NOT NULL, requested_by TEXT,
      created TEXT NOT NULL, done TEXT, detail TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (source, source_id)
    );
    CREATE TABLE IF NOT EXISTS bridge_mail_seen (
      student_id TEXT NOT NULL, opportunity_id TEXT NOT NULL, created TEXT NOT NULL,
      PRIMARY KEY (student_id, opportunity_id)
    );
  `);
  return db;
}

export function emailLive() {
  return process.env.CAMPUS_EMAIL_MODE === "live";
}

export function validEmail(value: unknown): value is string {
  return typeof value === "string" && value.length <= 254 &&
    /^[^\s@<>"',;]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/.test(value);
}

/** Enough to recognise an address in the audit log without publishing it. */
export function maskEmail(value: string) {
  const [user = "", domain = ""] = value.split("@");
  return (user.slice(0, 1) || "?") + "***@" + domain;
}

export function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

export function appUrl(path: string) {
  const base = process.env.CAMPUS_PUBLIC_URL?.trim() || "http://localhost:3011";
  return new URL(path, base).href;
}

/** Queue one email. Returns false for an invalid address or a key that was already queued. */
export function queueMail(mail: MailInput, now = new Date()): boolean {
  if (!validEmail(mail.to) || !mail.key) return false;
  const result = mailStore().prepare(`INSERT OR IGNORE INTO bridge_mail
    (key,kind,to_email,subject,text,html,created,channel) VALUES (?,?,?,?,?,?,?,?)`)
    .run(mail.key.slice(0, 200), mail.kind, mail.to.toLowerCase(), mail.subject.slice(0, 200),
      mail.text.slice(0, 20_000), mail.html.slice(0, 60_000), now.toISOString(), emailLive() ? "resend" : "sandbox");
  return result.changes === 1;
}

export function mailQueued(key: string) {
  return Boolean(mailStore().prepare("SELECT 1 FROM bridge_mail WHERE key=?").get(key));
}

/** Ask the worker to email an announcement or circular once it is published. */
export function requestMail(source: "announcement" | "circular", sourceId: string, requestedBy: string | null, now = new Date()) {
  mailStore().prepare(`INSERT OR IGNORE INTO bridge_mail_requests (source,source_id,requested_by,created)
    VALUES (?,?,?,?)`).run(source, sourceId, requestedBy, now.toISOString());
}

export class MailError extends Error {
  constructor(message: string, readonly permanent: boolean) {
    super(message);
  }
}

export type Sender = (row: MailRow) => Promise<string>;

/**
 * One Resend API call. The key never appears in logs or errors.
 * CAMPUS_EMAIL_REDIRECT sends every message to one test inbox, so demo accounts
 * (example.com addresses) never cause a bounce and no real student is emailed.
 */
export async function resendSend(row: MailRow, fetcher: typeof fetch = fetch): Promise<string> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) throw new MailError("RESEND_API_KEY is not set", false);
  const from = process.env.CAMPUS_EMAIL_FROM?.trim() || "BVCITS CampusBridge <onboarding@resend.dev>";
  const redirect = process.env.CAMPUS_EMAIL_REDIRECT?.trim();
  const redirected = validEmail(redirect) && redirect.toLowerCase() !== row.to.toLowerCase();
  const note = redirected ? `Demo copy · addressed to ${maskEmail(row.to)}` : "";
  let response: Response;
  try {
    response = await fetcher("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      headers: {
        Authorization: "Bearer " + apiKey,
        "Content-Type": "application/json",
        "Idempotency-Key": row.key.slice(0, 256),
      },
      body: JSON.stringify({
        from,
        to: [redirected ? redirect : row.to],
        subject: row.subject,
        text: note ? note + "\n\n" + row.text : row.text,
        html: note ? `<p style="margin:0 0 12px;color:#92400e;font:13px Arial,sans-serif">${escapeHtml(note)}</p>` + row.html : row.html,
        tags: [{ name: "kind", value: row.kind }],
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new MailError("Resend unreachable", false);
  }
  const data = await response.json().catch(() => null) as { id?: unknown; name?: unknown } | null;
  if (response.ok) return typeof data?.id === "string" ? data.id : "sent";
  const name = typeof data?.name === "string" ? data.name.replace(/[^\w-]/g, "").slice(0, 40) : "error";
  // 400 and 422 are payload problems a retry cannot fix. 401/403 are usually a
  // missing or mistyped key, which the admin can fix while retries continue.
  const permanent = response.status === 400 || response.status === 422;
  throw new MailError(`Resend ${response.status} ${name}`, permanent);
}

function dailyLimit() {
  const value = Number(process.env.CAMPUS_EMAIL_DAILY_LIMIT ?? 90);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 90;
}

function toRow(row: Record<string, unknown>): MailRow {
  return {
    key: String(row.key), kind: String(row.kind) as MailKind, to: String(row.to_email),
    subject: String(row.subject), text: String(row.text), html: String(row.html),
    created: String(row.created), channel: row.channel === "resend" ? "resend" : "sandbox",
    delivered: row.delivered ? String(row.delivered) : null, failed: row.failed ? String(row.failed) : null,
    attempts: Number(row.attempts),
  };
}

/** Deliver due mail. Returns how many messages were sent (or recorded in the sandbox). */
export async function deliverMail(now = new Date(), send: Sender = row => resendSend(row)) {
  const db = mailStore();
  const channel = emailLive() ? "resend" : "sandbox";
  let room = 8;
  if (channel === "resend") {
    // Stay inside the free plan (100 emails a day): count the last 24 hours.
    const since = new Date(now.getTime() - 86_400_000).toISOString();
    const sent = Number(db.prepare(`SELECT count(*) AS n FROM bridge_mail
      WHERE channel='resend' AND delivered >= ?`).get(since)?.n ?? 0);
    room = Math.min(room, dailyLimit() - sent);
    if (room <= 0) return 0;
  }
  const due = db.prepare(`SELECT * FROM bridge_mail WHERE delivered IS NULL AND failed IS NULL
    AND channel=? AND next_try<=? ORDER BY created LIMIT ?`).all(channel, now.getTime(), room);
  let delivered = 0;
  for (const raw of due) {
    const row = toRow(raw);
    // Claim one row at a time, so a crashed worker's lease simply expires.
    const claimed = db.prepare(`UPDATE bridge_mail SET attempts=attempts+1, next_try=?
      WHERE key=? AND delivered IS NULL AND failed IS NULL AND next_try<=?`)
      .run(now.getTime() + 120_000, row.key, now.getTime());
    if (!claimed.changes) continue;
    const target = `${row.kind} · ${maskEmail(row.to)}`;
    if (channel === "sandbox") {
      db.prepare("UPDATE bridge_mail SET delivered=? WHERE key=?").run(now.toISOString(), row.key);
      audit(null, "email.sandbox", target);
      delivered++;
      continue;
    }
    try {
      const id = await send(row);
      db.prepare("UPDATE bridge_mail SET delivered=?, provider_id=? WHERE key=?").run(now.toISOString(), id.slice(0, 80), row.key);
      audit(null, "email.sent", target);
      delivered++;
    } catch (error) {
      const reason = error instanceof Error ? error.message.slice(0, 120) : "error";
      const permanent = error instanceof MailError && error.permanent;
      if (permanent || row.attempts + 1 >= MAX_ATTEMPTS) {
        db.prepare("UPDATE bridge_mail SET failed=? WHERE key=?").run(now.toISOString() + " · " + reason, row.key);
        audit(null, "email.failed", target, reason);
      } else {
        const backoff = Math.min(3_600_000, 60_000 * 2 ** row.attempts);
        db.prepare("UPDATE bridge_mail SET next_try=? WHERE key=?").run(now.getTime() + backoff, row.key);
        audit(null, "email.retry", target, reason);
      }
    }
  }
  return delivered;
}

export function recentMail(limit = 30) {
  return mailStore().prepare(`SELECT key,kind,to_email,subject,created,channel,delivered,failed,attempts
    FROM bridge_mail ORDER BY created DESC LIMIT ?`).all(limit).map(row => ({
      key: String(row.key), kind: String(row.kind), to: maskEmail(String(row.to_email)),
      subject: String(row.subject), created: String(row.created), channel: String(row.channel),
      delivered: row.delivered ? String(row.delivered) : null, failed: row.failed ? String(row.failed) : null,
      attempts: Number(row.attempts),
    }));
}

export function mailCounts() {
  const row = mailStore().prepare(`SELECT
    sum(delivered IS NOT NULL AND channel='resend') AS sent,
    sum(delivered IS NOT NULL AND channel='sandbox') AS sandbox,
    sum(delivered IS NULL AND failed IS NULL) AS queued,
    sum(failed IS NOT NULL) AS failed FROM bridge_mail`).get();
  return { sent: Number(row?.sent ?? 0), sandbox: Number(row?.sandbox ?? 0), queued: Number(row?.queued ?? 0), failed: Number(row?.failed ?? 0) };
}

/** A small, accessible email layout. Every value is escaped; links must be http(s). */
export function renderMail(input: {
  heading: string;
  intro: string[];
  items?: { title: string; meta?: string; url?: string }[];
  action?: { label: string; url: string };
  footer: string;
}) {
  const link = (url: string) => /^https?:\/\//i.test(url) ? url : "";
  const text = [
    input.heading, "", ...input.intro,
    ...(input.items ?? []).flatMap(item => ["", "• " + item.title, ...(item.meta ? ["  " + item.meta] : []), ...(item.url && link(item.url) ? ["  " + item.url] : [])]),
    ...(input.action && link(input.action.url) ? ["", input.action.label + ": " + input.action.url] : []),
    "", "—", input.footer,
  ].join("\n");
  const items = (input.items ?? []).map(item => {
    const title = item.url && link(item.url)
      ? `<a href="${escapeHtml(item.url)}" style="color:#7f1d1d;font-weight:bold">${escapeHtml(item.title)}</a>`
      : `<strong>${escapeHtml(item.title)}</strong>`;
    return `<li style="margin:0 0 12px">${title}${item.meta ? `<br><span style="color:#57534e">${escapeHtml(item.meta)}</span>` : ""}</li>`;
  }).join("");
  const html = `<div style="max-width:560px;margin:0 auto;font:15px/1.5 Arial,sans-serif;color:#1c1917">
<h1 style="font-size:20px;color:#7f1d1d;margin:0 0 12px">${escapeHtml(input.heading)}</h1>
${input.intro.map(line => `<p style="margin:0 0 10px;white-space:pre-line">${escapeHtml(line)}</p>`).join("\n")}
${items ? `<ul style="padding-left:18px;margin:12px 0">${items}</ul>` : ""}
${input.action && link(input.action.url) ? `<p style="margin:18px 0"><a href="${escapeHtml(input.action.url)}" style="background:#7f1d1d;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:bold">${escapeHtml(input.action.label)}</a></p>` : ""}
<hr style="border:none;border-top:1px solid #e7e5e4;margin:20px 0">
<p style="font-size:12px;color:#78716c;margin:0">${escapeHtml(input.footer)}</p>
</div>`;
  return { text, html };
}
