// Audit log (R4.4): every critical action is written with who, when and what.
// Only the admin role can read it (GET /api/cb/audit).

import { createHash } from "node:crypto";
import type { Db } from "./db";
import { iso } from "./db";
import { redact } from "./redact";

export const CRITICAL_ACTIONS = [
  "auth.login",
  "auth.login_failed",
  "auth.logout",
  "auth.denied",
  "circular.requested",
  "circular.submitted",
  "circular.edited",
  "circular.approved",
  "circular.rejected",
  "circular.published",
  "circular.publish_failed",
  "opportunity.feeds_refreshed",
  "scheduler.run",
  "telegram.linked",
  "rate_limit.exceeded",
] as const;
export type AuditAction = (typeof CRITICAL_ACTIONS)[number];

export interface AuditActor {
  id: string | null;
  email: string | null;
  role: string | null;
}

export interface AuditEntry {
  id: number;
  at: string | null;
  actorEmail: string | null;
  actorRole: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  outcome: string;
  details: unknown;
}

/** Hash, not the raw IP — enough to spot abuse from one source without storing it. */
export function hashIp(ip: string | null): string | null {
  if (!ip) return null;
  const salt = process.env.CB_IP_SALT || "campusbridge";
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 16);
}

export async function writeAudit(
  db: Db,
  entry: {
    actor: AuditActor | null;
    action: AuditAction;
    targetType?: string;
    targetId?: string;
    outcome?: "success" | "denied" | "failure";
    details?: Record<string, unknown>;
    ip?: string | null;
  },
): Promise<void> {
  try {
    await db.query(
      `insert into cb_audit_log (actor_id, actor_email, actor_role, action, target_type, target_id, outcome, details, ip_hash)
       values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)`,
      [
        entry.actor?.id ?? null,
        entry.actor?.email ?? null,
        entry.actor?.role ?? null,
        entry.action,
        entry.targetType ?? null,
        entry.targetId ?? null,
        entry.outcome ?? "success",
        JSON.stringify(redact(entry.details ?? {})),
        hashIp(entry.ip ?? null),
      ],
    );
  } catch (err) {
    // An audit write failing must never take the request down with it.
    console.error("[campusbridge] audit write failed", err instanceof Error ? err.message : err);
  }
}

export async function listAudit(
  db: Db,
  opts: { limit?: number; action?: string } = {},
): Promise<AuditEntry[]> {
  const limit = Math.min(Math.max(opts.limit ?? 100, 1), 500);
  const rows = await db.query<Record<string, unknown>>(
    `select id, at, actor_email, actor_role, action, target_type, target_id, outcome, details
       from cb_audit_log
      where ($1::text is null or action = $1)
      order by at desc, id desc
      limit $2`,
    [opts.action ?? null, limit],
  );
  return rows.map((r) => ({
    id: Number(r.id),
    at: iso(r.at),
    actorEmail: (r.actor_email as string) ?? null,
    actorRole: (r.actor_role as string) ?? null,
    action: String(r.action),
    targetType: (r.target_type as string) ?? null,
    targetId: (r.target_id as string) ?? null,
    outcome: String(r.outcome),
    details: r.details ?? null,
  }));
}
