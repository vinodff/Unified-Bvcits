import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { audit, bridgeDb, enqueue, setRoute, transaction } from "./db";
import { BridgeError, type BridgeActor, type Lang } from "../../shared/bridge/shared";
import { draftCircular, type Draft } from "./circulars-draft";
import { requestMail } from "./email";

export type Stage = "pending" | "rejected" | "approved" | "scheduled" | "published";
export type Change = "request" | "create" | "edit" | "resubmit" | "approve" | "reject" | "schedule" | "publish";
export interface Circular {
  id: string;
  version: number;
  author: string;
  department: string;
  title: string;
  body: string;
  stage: Stage;
  action: Change;
  actor: string;
  actorName: string;
  updatedAt: string;
  publishAt: string | null;
  note: string;
  method: Draft["method"] | "manual";
}

// Revisions are append-only. A decision and its exact copy form one row so a
// schedule cannot accidentally publish an earlier or unreviewed draft.
function store() {
  const db = bridgeDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS circular_revisions (
      id TEXT NOT NULL, version INTEGER NOT NULL,
      author TEXT NOT NULL, department TEXT NOT NULL,
      title TEXT NOT NULL, body TEXT NOT NULL,
      stage TEXT NOT NULL CHECK(stage IN ('pending','rejected','approved','scheduled','published')),
      action TEXT NOT NULL, actor TEXT NOT NULL, actorName TEXT NOT NULL,
      updatedAt TEXT NOT NULL, publishAt TEXT, note TEXT NOT NULL, method TEXT NOT NULL,
      PRIMARY KEY (id, version)
    );
    CREATE INDEX IF NOT EXISTS circular_due ON circular_revisions(stage, publishAt);
    CREATE INDEX IF NOT EXISTS circular_activity ON bridge_audit(id DESC)
      WHERE action GLOB 'circular.*' OR (action GLOB 'telegram.*' AND target GLOB 'circular:*');
    CREATE INDEX IF NOT EXISTS mail_activity ON bridge_audit(id DESC) WHERE action GLOB 'email.*';
    CREATE TRIGGER IF NOT EXISTS circular_lock_update BEFORE UPDATE ON circular_revisions
      BEGIN SELECT RAISE(ABORT, 'Circular revisions are immutable'); END;
    CREATE TRIGGER IF NOT EXISTS circular_lock_delete BEFORE DELETE ON circular_revisions
      BEGIN SELECT RAISE(ABORT, 'Circular revisions are immutable'); END;
    CREATE VIEW IF NOT EXISTS current_circulars AS
      SELECT rev.* FROM circular_revisions rev
      WHERE NOT EXISTS (
        SELECT 1 FROM circular_revisions newer
        WHERE newer.id=rev.id AND newer.version > rev.version
      );
  `);
  return db;
}

function append(row: Circular, actor: BridgeActor | null, extra = ""): Circular {
  bridgeDb().prepare(`INSERT INTO circular_revisions
    (id,version,author,department,title,body,stage,action,actor,actorName,updatedAt,publishAt,note,method)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(row.id, row.version, row.author, row.department, row.title, row.body,
      row.stage, row.action, row.actor, row.actorName, row.updatedAt, row.publishAt, row.note, row.method);
  audit(actor, "circular." + row.action, row.id, `${row.department} · v${row.version}${extra ? " · " + extra : ""}`);
  const key = "circular:" + row.id;
  if (row.stage === "scheduled") setRoute(key, row.department);
  if (row.stage === "published") {
    if (row.version > 1) {
      const previous = bridgeDb().prepare("SELECT stage FROM circular_revisions WHERE id=? AND version=?")
        .get(row.id,row.version-1);
      if (previous?.stage === "approved") setRoute(key,row.department);
    }
    enqueue(key, `${row.department} · ${row.title}\n\n${row.body}`);
    // Students of the department also get it by email, once.
    requestMail("circular", row.id, actor?.id ?? null);
  }
  return row;
}

function allowed(user: BridgeActor, row: Circular) {
  if (user.role === "admin") return true;
  if (row.department !== user.department) return false;
  return user.role === "hod" || (user.role === "staff" && row.author === user.id);
}

function forbidden(action?: Change): never {
  throw new BridgeError(403, "Circular access denied", action && "circular." + action);
}

function invalid(): never {
  throw new BridgeError(400, "Check circular fields");
}

function conflict(): never {
  throw new BridgeError(409, "Circular changed. Reload before continuing.");
}

function text(value: unknown, min: number, max: number): string {
  if (typeof value !== "string" || !value.isWellFormed() || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(value)) invalid();
  const clean = value.trim();
  if (clean.length < min || clean.length > max) invalid();
  return clean;
}

function subject(value: unknown, min: number) {
  return text(value, min, 160).replace(/\s+/gu, " ");
}

function actorFields(user: BridgeActor | null, now: Date) {
  return {
    actor: user?.id ?? "scheduler",
    // Name and role, so the trail reads "Demo HoD · hod" rather than an id fragment.
    actorName: user ? user.name.slice(0, 80) + " · " + user.role : "scheduler",
    updatedAt: now.toISOString(),
  };
}

function loadLatest(id: unknown) {
  const row = store().prepare("SELECT * FROM current_circulars WHERE id=?").get(text(id, 36, 36));
  if (!row) throw new BridgeError(404, "Circular not found");
  return row as unknown as Circular;
}

/** One opaque change marker per viewer. Revisions and Telegram results are
 * audited in the same transaction as the change, including worker writes. */
export function circularRevision(user: BridgeActor): string {
  const last = store().prepare(`SELECT a.id FROM bridge_audit a
    JOIN circular_revisions r ON r.version=1 AND r.id=CASE
      WHEN a.action GLOB 'circular.*' THEN a.target
      ELSE substr(a.target, length('circular:') + 1)
    END
    WHERE (a.action GLOB 'circular.*' OR (a.action GLOB 'telegram.*' AND a.target GLOB 'circular:*'))
      AND (?='admin' OR r.department=?)
      AND (a.action='circular.publish' OR ? IN ('admin','hod') OR (?='staff' AND r.author=?))
    ORDER BY a.id DESC LIMIT 1`)
    .get(user.role, user.department, user.role, user.role, user.id);
  // Admin channels also refresh as the worker sends mail or schedules retries.
  const mail = user.role === "admin" ? bridgeDb().prepare(
    "SELECT id FROM bridge_audit WHERE action GLOB 'email.*' ORDER BY id DESC LIMIT 1"
  ).get() : undefined;
  return createHash("sha256").update(JSON.stringify([user.id,user.role,user.department,last?.id,mail?.id])).digest("hex");
}

export function listPublished(user: BridgeActor, limit = 100) {
  const all = user.role === "admin";
  return store().prepare(`SELECT id,title,body,department,updatedAt FROM current_circulars
    WHERE stage='published' AND (? = 1 OR department=?) ORDER BY updatedAt DESC, id LIMIT ?`)
    .all(all ? 1 : 0, user.department, limit) as unknown as Pick<Circular, "id" | "title" | "body" | "department" | "updatedAt">[];
}

/** Active requests for the dashboard. Put work this viewer can act on first. */
export function circularInbox(user: BridgeActor) {
  if (user.role === "student") return [];
  const priority = { staff: "rejected", hod: "pending", admin: "approved" }[user.role];
  return store().prepare(`SELECT id, title, department, stage FROM current_circulars
    WHERE stage != 'published' AND (? = 'admin' OR department = ?)
      AND (? != 'staff' OR author = ?)
      AND (? != 'hod' OR stage != 'pending' OR author != ?)
    ORDER BY (stage = ?) DESC, updatedAt DESC, id LIMIT 3`)
    .all(user.role, user.department, user.role, user.id, user.role, user.id, priority) as unknown as
      Pick<Circular, "id" | "title" | "department" | "stage">[];
}

export type Delivery = "sent" | "sandbox" | "queued" | "pending";

/** Return status only. Staff can track their own publications, HODs their department. */
export function circularDeliveries(user: BridgeActor, ids: string[]): Map<string, Delivery> {
  const statuses = new Map<string, Delivery>();
  if (!ids.length || user.role === "student") return statuses;
  const rows = store().prepare(`SELECT c.id, o.delivered, o.attempts, coalesce(o.channel, r.channel, 'sandbox') AS channel
    FROM current_circulars c JOIN bridge_outbox o ON o.key = 'circular:' || c.id
    LEFT JOIN bridge_routes r ON r.key = o.key
    WHERE c.stage = 'published' AND c.id IN (SELECT value FROM json_each(?))
      AND (? = 'admin' OR c.department = ?) AND (? != 'staff' OR c.author = ?)`)
    .all(JSON.stringify(ids), user.role, user.department, user.role, user.id);
  for (const row of rows) {
    statuses.set(String(row.id), row.channel === "sandbox" ? "sandbox"
      : row.delivered ? "sent" : row.attempts ? "pending" : "queued");
  }
  return statuses;
}

export function listCirculars(user: BridgeActor, queue: "review" | "schedule" | "history" = "history") {
  if (user.role === "student") forbidden();
  const all = user.role === "admin";
  return store().prepare(`SELECT * FROM current_circulars
    WHERE (? = 1 OR department=?) AND (? = 1 OR author=?)
      AND (? = 'history' OR (? = 'review' AND stage='pending' AND author != ?)
        OR (? = 'schedule' AND stage IN ('approved','scheduled')))
    ORDER BY updatedAt DESC LIMIT 200`)
    .all(all ? 1 : 0, user.department, user.role === "staff" ? 0 : 1, user.id,
      queue, queue, user.id, queue) as unknown as Circular[];
}

export function circularHistory(user: BridgeActor, id: string) {
  if (user.role === "student") forbidden();
  const row = loadLatest(id);
  if (!allowed(user, row)) forbidden();
  return bridgeDb().prepare("SELECT * FROM circular_revisions WHERE id=? ORDER BY version DESC")
    .all(row.id) as unknown as Circular[];
}

async function requestCircular(user: BridgeActor, input: Record<string, unknown>, lang: Lang, now: Date) {
  const department = user.department;
  if (user.role !== "staff" || !department) forbidden("request");
  const title = subject(input.title ?? "", 0);
  if (title && title.length < 3) invalid();
  const details = text(input.details, 10, 2000);
  const draft = await draftCircular({ title, details, department, lang }, now);
  if (draft.title.length < 3) invalid();
  store();
  const { ms, ...fields } = draft;
  return transaction(() => append({
    ...fields,
    id: randomUUID(), version: 1, author: user.id, department, stage: "pending", action: "request",
    ...actorFields(user, now), publishAt: null, note: details,
  }, user, `${draft.method} draft in ${(ms / 1000).toFixed(1)}s`));
}

/** A department head submits final copy directly to the admin publication queue.
 * Always start a new circular so this cannot approve an existing staff request. */
function createCircular(user: BridgeActor, input: Record<string, unknown>, now: Date) {
  const department = user.department;
  if (user.role !== "hod" || !department?.trim()) forbidden("create");
  const title = subject(input.title, 3);
  const body = text(input.body, 10, 3000);
  store();
  return transaction(() => append({
    id: randomUUID(), version: 1, author: user.id, department, title, body,
    stage: "approved", action: "create", method: "manual",
    ...actorFields(user, now), publishAt: null, note: "",
  }, user));
}

function publish(row: Circular, user: BridgeActor | null, now: Date) {
  if (row.stage !== "approved" && row.stage !== "scheduled") conflict();
  return append({ ...row, version: row.version + 1, ...actorFields(user, now),
    stage: "published", action: "publish", note: "", publishAt: now.toISOString() }, user);
}

export async function changeCircular(user: BridgeActor, input: Record<string, unknown>, lang: Lang, now = new Date()) {
  const { action } = input;
  if (action === "request") return requestCircular(user, input, lang, now);
  if (action === "create") return createCircular(user, input, now);
  if (action === "edit") {
    if (user.role !== "staff" && user.role !== "hod") forbidden(action);
  } else if (action === "approve" || action === "reject") {
    if (user.role !== "hod") forbidden(action);
  } else if (action === "schedule" || action === "publish") {
    if (user.role !== "admin") forbidden(action);
  } else invalid();

  if (!Number.isSafeInteger(input.version)) invalid();
  return transaction(() => {
    const row = loadLatest(input.id);
    if (!allowed(user, row) || (user.role === "hod" && user.id === row.author)) forbidden(action);
    if (row.version !== input.version) conflict();
    const next = {
      ...row, ...actorFields(user, now), version: row.version + 1, note: "",
    };

    if (action === "publish") return publish(row, user, now);
    if (action === "schedule") {
      if (row.stage !== "approved" && row.stage !== "scheduled") conflict();
      const date = text(input.publishAt, 20, 30);
      const at = Date.parse(date);
      if (!Number.isFinite(at) || new Date(at).toISOString() !== date ||
          at <= now.getTime() || at > now.getTime() + 366 * 86_400_000) invalid();
      return append({ ...next, action, stage: "scheduled", publishAt: date }, user);
    }

    const resubmitting = row.stage === "rejected" && user.role === "staff" && action === "edit";
    if (row.stage !== "pending" && !resubmitting) conflict();
    if (action === "edit") {
      const title = subject(input.title, 3);
      const body = text(input.body, 10, 3000);
      if (!resubmitting && title === row.title && body === row.body) invalid();
      return append({ ...next, action: resubmitting ? "resubmit" : "edit", title, body, stage: "pending" }, user);
    }
    if (action === "reject") {
      return append({ ...next, action, stage: "rejected", note: text(input.reason, 3, 500) }, user);
    }
    return append({ ...next, action: "approve", stage: "approved" }, user);
  });
}

/** Run from the scheduler. Publication, audit and outbox commit together. */
export function publishDue(now: Date = new Date()): number {
  const db = store();
  return transaction(() => {
    const rows = db.prepare(`SELECT * FROM current_circulars WHERE stage='scheduled'
      AND publishAt <= ? ORDER BY publishAt LIMIT 100`).all(now.toISOString()) as unknown as Circular[];
    for (const row of rows) publish(row, null, now);
    return rows.length;
  });
}
