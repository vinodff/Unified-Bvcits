// Circular workflow service (R1): request → AI draft → HOD approve/edit/reject
// → scheduled publish to the portal + Telegram, with every step recorded in
// cb_circular_events (who, when, what changed) and critical ones in the audit log.

import { writeAudit } from "../audit";
import { telegramConfig } from "../config";
import type { Db } from "../db";
import { iso } from "../db";
import { conflict, forbidden, notFound } from "../errors";
import { allowed } from "@/shared/campusbridge/roles";
import { sendTelegram } from "../telegram";
import type { PublicUser } from "../users";
import { isUuid } from "../users";
import { draftCircular, type DraftRequest } from "./drafter";
import { circularToTelegram, formatCircular, refNumber, type FormattedCircular } from "@/shared/campusbridge/circulars/format";
import { decide, type CircularAction, type CircularStatus, hodCovers } from "@/shared/campusbridge/circulars/state";

export interface Circular {
  id: string;
  refNo: string | null;
  title: string;
  subject: string;
  body: string;
  department: string;
  audience: string;
  category: string;
  status: CircularStatus;
  version: number;
  request: DraftRequest & { publishAt?: string | null };
  draftSource: string;
  draftMs: number;
  requestedBy: { id: string; name: string };
  approvedBy: { id: string; name: string } | null;
  approvedAt: string | null;
  rejectedReason: string | null;
  publishAt: string | null;
  publishedAt: string | null;
  channels: string[];
  channelResults: Record<string, unknown>;
  createdAt: string | null;
  updatedAt: string | null;
  formatted: FormattedCircular;
}

export interface CircularEvent {
  id: number;
  at: string | null;
  actorName: string;
  actorRole: string;
  action: string;
  fromStatus: string | null;
  toStatus: string | null;
  version: number | null;
  changes: Record<string, { before: unknown; after: unknown }> | null;
  note: string | null;
}

const SELECT = `
  select c.*, ru.full_name as requested_by_name, au.full_name as approved_by_name
    from cb_circulars c
    join cb_users ru on ru.id = c.requested_by
    left join cb_users au on au.id = c.approved_by`;

type CircularRow = Record<string, unknown>;

function toCircular(r: CircularRow): Circular {
  const status = String(r.status) as CircularStatus;
  const publishedAt = iso(r.published_at);
  return {
    id: String(r.id),
    refNo: (r.ref_no as string) ?? null,
    title: String(r.title),
    subject: String(r.subject),
    body: String(r.body),
    department: String(r.department),
    audience: String(r.audience),
    category: String(r.category),
    status,
    version: Number(r.version),
    request: r.request as Circular["request"],
    draftSource: String(r.draft_source),
    draftMs: Number(r.draft_ms),
    requestedBy: { id: String(r.requested_by), name: String(r.requested_by_name ?? "") },
    approvedBy: r.approved_by ? { id: String(r.approved_by), name: String(r.approved_by_name ?? "") } : null,
    approvedAt: iso(r.approved_at),
    rejectedReason: (r.rejected_reason as string) ?? null,
    publishAt: iso(r.publish_at),
    publishedAt,
    channels: (r.channels as string[]) ?? [],
    channelResults: (r.channel_results as Record<string, unknown>) ?? {},
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
    formatted: formatCircular({
      refNo: (r.ref_no as string) ?? null,
      date: publishedAt ?? iso(r.approved_at) ?? iso(r.created_at),
      subject: String(r.subject),
      body: String(r.body),
      department: String(r.department),
      audience: String(r.audience),
    }),
  };
}

// --- visibility --------------------------------------------------------------

export function canView(viewer: PublicUser | null, c: Pick<Circular, "status" | "department" | "requestedBy">): boolean {
  if (c.status === "PUBLISHED") return true;
  if (!viewer || !allowed(viewer.role, "circular.viewDrafts")) return false;
  if (viewer.role === "admin") return true;
  if (c.requestedBy.id === viewer.id) return true;
  return hodCovers({ id: viewer.id, role: viewer.role, department: viewer.department }, { status: c.status, requestedBy: c.requestedBy.id, department: c.department });
}

// --- events -------------------------------------------------------------------

async function recordEvent(
  db: Db,
  circularId: string,
  actor: PublicUser | "system",
  action: string,
  from: string | null,
  to: string | null,
  version: number | null,
  changes?: Record<string, { before: unknown; after: unknown }> | null,
  note?: string | null,
) {
  await db.query(
    `insert into cb_circular_events (circular_id, actor_id, actor_name, actor_role, action, from_status, to_status, version, changes, note)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10)`,
    [
      circularId,
      actor === "system" ? null : actor.id,
      actor === "system" ? "CampusBridge Scheduler" : actor.fullName,
      actor === "system" ? "system" : actor.role,
      action,
      from,
      to,
      version,
      changes ? JSON.stringify(changes) : null,
      note ?? null,
    ],
  );
}

export async function getHistory(db: Db, viewer: PublicUser | null, id: string): Promise<CircularEvent[]> {
  // getCircular enforces visibility: drafts' histories are as private as the drafts.
  const c = await getCircular(db, viewer, id);
  const rows = await db.query<Record<string, unknown>>(
    "select * from cb_circular_events where circular_id = $1 order by at asc, id asc",
    [c.id],
  );
  return rows.map((r) => ({
    id: Number(r.id),
    at: iso(r.at),
    actorName: String(r.actor_name),
    actorRole: String(r.actor_role),
    action: String(r.action),
    fromStatus: (r.from_status as string) ?? null,
    toStatus: (r.to_status as string) ?? null,
    version: r.version === null || r.version === undefined ? null : Number(r.version),
    changes: (r.changes as CircularEvent["changes"]) ?? null,
    note: (r.note as string) ?? null,
  }));
}

// --- reads -------------------------------------------------------------------

async function loadRow(db: Db, id: string): Promise<Circular | null> {
  if (!isUuid(id)) return null;
  const rows = await db.query<CircularRow>(`${SELECT} where c.id = $1`, [id]);
  return rows[0] ? toCircular(rows[0]) : null;
}

export async function getCircular(db: Db, viewer: PublicUser | null, id: string): Promise<Circular> {
  const c = await loadRow(db, id);
  // Not-visible and not-existing look the same, so drafts cannot be probed by id.
  if (!c || !canView(viewer, c)) throw notFound("Circular not found.");
  return c;
}

export async function listCirculars(db: Db, viewer: PublicUser, opts: { status?: CircularStatus } = {}): Promise<Circular[]> {
  const rows = await db.query<CircularRow>(
    `${SELECT} where ($1::text is null or c.status = $1) order by c.updated_at desc limit 200`,
    [opts.status ?? null],
  );
  return rows.map(toCircular).filter((c) => canView(viewer, c));
}

export async function listPublished(db: Db, limit = 50): Promise<Circular[]> {
  const rows = await db.query<CircularRow>(
    `${SELECT} where c.status = 'PUBLISHED' order by c.published_at desc limit $1`,
    [Math.min(Math.max(limit, 1), 200)],
  );
  return rows.map(toCircular);
}

/** Circulars waiting for THIS HOD's decision. */
export async function pendingFor(db: Db, hod: PublicUser): Promise<Circular[]> {
  const all = await listCirculars(db, hod, { status: "PENDING_APPROVAL" });
  return all.filter((c) => hodCovers({ id: hod.id, role: hod.role, department: hod.department }, { status: c.status, requestedBy: c.requestedBy.id, department: c.department }) && c.requestedBy.id !== hod.id);
}

// --- writes ------------------------------------------------------------------

function guard(action: CircularAction, c: Circular, actor: PublicUser | "system"): CircularStatus {
  const d = decide(
    action,
    { status: c.status, requestedBy: c.requestedBy.id, department: c.department },
    actor === "system" ? "system" : { id: actor.id, role: actor.role, department: actor.department },
  );
  if (!d.ok) throw d.status === 403 ? forbidden(d.reason) : conflict(d.reason);
  return d.to;
}

export interface RequestInput extends DraftRequest {
  publishAt?: string | null;
  submit?: boolean;
}

export async function requestCircular(
  db: Db,
  actor: PublicUser,
  input: RequestInput,
  opts: { useModel?: boolean; ip?: string | null } = {},
): Promise<Circular> {
  if (!allowed(actor.role, "circular.request")) throw forbidden();
  // Staff and HODs request for their own department; admins for anything.
  const department = actor.role === "admin" ? input.department : input.department === "ALL" ? "ALL" : actor.department ?? input.department;

  const { submit, publishAt, ...draftReq } = input;
  const req: DraftRequest = { ...draftReq, department };
  const draft = await draftCircular(req, { useModel: opts.useModel });
  const status: CircularStatus = submit === false ? "DRAFT" : "PENDING_APPROVAL";

  const rows = await db.query<{ id: string }>(
    `insert into cb_circulars (title, subject, body, department, audience, category, status, request, draft_source, draft_ms, requested_by, publish_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11, $12) returning id`,
    [
      input.topic.trim(),
      draft.subject,
      draft.body,
      department,
      input.audience,
      input.category,
      status,
      JSON.stringify({ ...req, publishAt: publishAt ?? null }),
      draft.source,
      draft.ms,
      actor.id,
      publishAt ?? null,
    ],
  );
  const id = rows[0].id;
  await recordEvent(db, id, actor, "REQUESTED", null, "DRAFT", 1, null, input.topic.trim());
  await recordEvent(db, id, actor, "AI_DRAFTED", "DRAFT", "DRAFT", 1, null, `${draft.source} in ${draft.ms} ms`);
  if (status === "PENDING_APPROVAL") await recordEvent(db, id, actor, "SUBMITTED", "DRAFT", "PENDING_APPROVAL", 1);
  await writeAudit(db, {
    actor: { id: actor.id, email: actor.email, role: actor.role },
    action: "circular.requested",
    targetType: "circular",
    targetId: id,
    details: { department, draftSource: draft.source, draftMs: draft.ms, submitted: status === "PENDING_APPROVAL" },
    ip: opts.ip,
  });
  return (await loadRow(db, id))!;
}

export async function submitCircular(db: Db, actor: PublicUser, id: string): Promise<Circular> {
  const c = await getCircular(db, actor, id);
  const to = guard("submit", c, actor);
  const rows = await db.query(
    "update cb_circulars set status = $2, updated_at = now() where id = $1 and status = 'DRAFT' returning id",
    [id, to],
  );
  if (!rows.length) throw conflict("The circular changed — reload and try again.");
  await recordEvent(db, id, actor, "SUBMITTED", c.status, to, c.version);
  await writeAudit(db, { actor: { id: actor.id, email: actor.email, role: actor.role }, action: "circular.submitted", targetType: "circular", targetId: id });
  return (await loadRow(db, id))!;
}

export async function reviseCircular(db: Db, actor: PublicUser, id: string): Promise<Circular> {
  const c = await getCircular(db, actor, id);
  const to = guard("revise", c, actor);
  await db.query("update cb_circulars set status = $2, rejected_by = null, rejected_reason = null, updated_at = now() where id = $1", [id, to]);
  await recordEvent(db, id, actor, "REVISED", c.status, to, c.version);
  return (await loadRow(db, id))!;
}

export interface EditInput {
  subject?: string;
  body?: string;
  publishAt?: string | null;
  expectedVersion: number;
  note?: string;
}

export async function editCircular(db: Db, actor: PublicUser, id: string, input: EditInput): Promise<Circular> {
  const c = await getCircular(db, actor, id);
  const to = guard("edit", c, actor);
  if (c.version !== input.expectedVersion) throw conflict("Someone else changed this circular. Reload to see the latest version.");

  const changes: Record<string, { before: unknown; after: unknown }> = {};
  const subject = input.subject?.trim() ?? c.subject;
  const body = input.body?.trim() ?? c.body;
  if (subject !== c.subject) changes.subject = { before: c.subject, after: subject };
  if (body !== c.body) changes.body = { before: c.body, after: body };
  const publishAt = input.publishAt === undefined ? c.publishAt : input.publishAt;
  if ((publishAt ?? null) !== (c.publishAt ?? null)) changes.publishAt = { before: c.publishAt, after: publishAt };
  if (Object.keys(changes).length === 0) return c;

  const voidsApproval = c.status === "APPROVED";
  const rows = await db.query(
    `update cb_circulars
        set subject = $3, body = $4, publish_at = $5, status = $6, version = version + 1, updated_at = now(),
            approved_by = case when $7 then null else approved_by end,
            approved_at = case when $7 then null else approved_at end
      where id = $1 and version = $2 returning id`,
    [id, c.version, subject, body, publishAt ?? null, to, voidsApproval],
  );
  if (!rows.length) throw conflict("Someone else changed this circular. Reload to see the latest version.");
  await recordEvent(db, id, actor, "EDITED", c.status, to, c.version + 1, changes, voidsApproval ? "Edit after approval — approval withdrawn, needs re-approval." : input.note ?? null);
  await writeAudit(db, {
    actor: { id: actor.id, email: actor.email, role: actor.role },
    action: "circular.edited",
    targetType: "circular",
    targetId: id,
    details: { fields: Object.keys(changes), version: c.version + 1, approvalVoided: voidsApproval },
  });
  return (await loadRow(db, id))!;
}

async function nextRefNo(db: Db, department: string, now: Date): Promise<string> {
  const year = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", year: "numeric" }).format(now));
  const key = `circular:${department}:${year}`;
  const rows = await db.query<{ value: number }>(
    `insert into cb_counters (key, value) values ($1, 1)
     on conflict (key) do update set value = cb_counters.value + 1
     returning value`,
    [key],
  );
  return refNumber(department, year, Number(rows[0].value));
}

export async function approveCircular(
  db: Db,
  actor: PublicUser,
  id: string,
  input: { expectedVersion: number; publishAt?: string | null; note?: string },
  now = new Date(),
): Promise<Circular> {
  const c = await getCircular(db, actor, id);
  const to = guard("approve", c, actor);
  if (c.version !== input.expectedVersion) throw conflict("This circular was edited after you opened it. Review the latest version first.");

  const publishAt = input.publishAt ?? c.publishAt ?? now.toISOString();
  const refNo = c.refNo ?? (await nextRefNo(db, c.department, now));
  const rows = await db.query(
    `update cb_circulars
        set status = $3, approved_by = $4, approved_at = $5, publish_at = $6, ref_no = $7, updated_at = now()
      where id = $1 and version = $2 and status = 'PENDING_APPROVAL' returning id`,
    [id, c.version, to, actor.id, now.toISOString(), publishAt, refNo],
  );
  if (!rows.length) throw conflict("This circular changed while you were reviewing it.");
  const when = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }).format(new Date(publishAt));
  await recordEvent(db, id, actor, "APPROVED", c.status, to, c.version, null, `${input.note ? `${input.note}. ` : ""}Ref ${refNo}; publishes ${when} IST`);
  await writeAudit(db, {
    actor: { id: actor.id, email: actor.email, role: actor.role },
    action: "circular.approved",
    targetType: "circular",
    targetId: id,
    details: { refNo, publishAt, version: c.version },
  });
  return (await loadRow(db, id))!;
}

export async function rejectCircular(db: Db, actor: PublicUser, id: string, input: { reason: string; expectedVersion: number }): Promise<Circular> {
  const c = await getCircular(db, actor, id);
  const to = guard("reject", c, actor);
  if (c.version !== input.expectedVersion) throw conflict("This circular was edited after you opened it.");
  const rows = await db.query(
    `update cb_circulars set status = $3, rejected_by = $4, rejected_reason = $5, updated_at = now()
      where id = $1 and version = $2 and status = 'PENDING_APPROVAL' returning id`,
    [id, c.version, to, actor.id, input.reason.trim()],
  );
  if (!rows.length) throw conflict("This circular changed while you were reviewing it.");
  await recordEvent(db, id, actor, "REJECTED", c.status, to, c.version, null, input.reason.trim());
  await writeAudit(db, {
    actor: { id: actor.id, email: actor.email, role: actor.role },
    action: "circular.rejected",
    targetType: "circular",
    targetId: id,
    details: { reason: input.reason.trim() },
  });
  return (await loadRow(db, id))!;
}

// --- publishing ------------------------------------------------------------------

export interface PublishDeps {
  sendTelegram?: typeof sendTelegram;
  portalUrl?: string;
}

/**
 * Publishes one approved, due circular. The claim is a single conditional
 * UPDATE, so two scheduler ticks (or a tick and a "publish now") can never
 * publish the same circular twice, and an unapproved row can never be claimed.
 */
export async function publishOne(db: Db, id: string, now = new Date(), deps: PublishDeps = {}): Promise<Circular | null> {
  const claimed = await db.query<{ id: string }>(
    `update cb_circulars set status = 'PUBLISHING', updated_at = now()
      where id = $1 and status = 'APPROVED' and approved_by is not null and publish_at <= $2
      returning id`,
    [id, now.toISOString()],
  );
  if (!claimed.length) return null;
  await recordEvent(db, id, "system", "PUBLISHING", "APPROVED", "PUBLISHING", null);

  try {
    const c = (await loadRow(db, id))!;
    const results: Record<string, unknown> = { portal: { ok: true, at: now.toISOString() } };

    if (c.channels.includes("telegram")) {
      const { channelId } = telegramConfig();
      const formatted = formatCircular({ refNo: c.refNo, date: now, subject: c.subject, body: c.body, department: c.department, audience: c.audience });
      const base = deps.portalUrl ?? process.env.CB_PUBLIC_URL ?? "";
      const link = base ? `${base.replace(/\/$/, "")}/campusbridge/circulars/${c.id}` : undefined;
      const send = deps.sendTelegram ?? sendTelegram;
      const tg = await send(db, { chatId: channelId, text: circularToTelegram(formatted, link), refType: "circular", refId: c.id });
      results.telegram = { ...tg, at: now.toISOString() };
    }

    await db.query(
      `update cb_circulars set status = 'PUBLISHED', published_at = $2, channel_results = $3::jsonb, updated_at = now() where id = $1`,
      [id, now.toISOString(), JSON.stringify(results)],
    );
    const tg = results.telegram as { ok?: boolean; mode?: string; error?: string } | undefined;
    const note = tg ? `Portal ✓, Telegram ${tg.ok ? "✓" : "✗"} (${tg.mode}${tg.error ? `: ${tg.error}` : ""})` : "Portal ✓";
    await recordEvent(db, id, "system", "PUBLISHED", "PUBLISHING", "PUBLISHED", c.version, null, note);
    await writeAudit(db, {
      actor: { id: null, email: "scheduler", role: "system" },
      action: "circular.published",
      targetType: "circular",
      targetId: id,
      details: { refNo: c.refNo, channels: results },
    });
    return (await loadRow(db, id))!;
  } catch (err) {
    await db.query("update cb_circulars set status = 'APPROVED', updated_at = now() where id = $1 and status = 'PUBLISHING'", [id]);
    await recordEvent(db, id, "system", "PUBLISH_FAILED", "PUBLISHING", "APPROVED", null, null, err instanceof Error ? err.message : "unknown error");
    await writeAudit(db, { actor: { id: null, email: "scheduler", role: "system" }, action: "circular.publish_failed", targetType: "circular", targetId: id, outcome: "failure" });
    return null;
  }
}

/** Every approved circular whose time has come. Also unsticks a crashed publish. */
export async function publishDue(db: Db, now = new Date(), deps: PublishDeps = {}): Promise<string[]> {
  await db.query(
    `update cb_circulars set status = 'APPROVED', updated_at = now()
      where status = 'PUBLISHING' and updated_at < $1`,
    [new Date(now.getTime() - 5 * 60_000).toISOString()],
  );
  const due = await db.query<{ id: string }>(
    "select id from cb_circulars where status = 'APPROVED' and approved_by is not null and publish_at <= $1 order by publish_at asc limit 20",
    [now.toISOString()],
  );
  const published: string[] = [];
  for (const { id } of due) {
    const c = await publishOne(db, id, now, deps);
    if (c) published.push(c.id);
  }
  return published;
}

/** HOD/admin: stop waiting for the scheduled time. Still requires prior approval. */
export async function publishNow(db: Db, actor: PublicUser, id: string, deps: PublishDeps = {}): Promise<Circular> {
  if (!allowed(actor.role, "circular.publishNow")) throw forbidden();
  const c = await getCircular(db, actor, id);
  if (c.status !== "APPROVED") throw conflict(`Only an approved circular can be published (this one is ${c.status}).`);
  const now = new Date();
  await db.query("update cb_circulars set publish_at = $2 where id = $1 and status = 'APPROVED'", [id, now.toISOString()]);
  await recordEvent(db, id, actor, "PUBLISH_NOW", "APPROVED", "APPROVED", c.version, { publishAt: { before: c.publishAt, after: now.toISOString() } });
  const published = await publishOne(db, id, now, deps);
  if (!published) throw conflict("Could not publish — it may already be publishing.");
  return published;
}
