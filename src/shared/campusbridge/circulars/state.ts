// Circular approval state machine (R1.2: nothing is published without approval).
//
//   DRAFT ──submit──▶ PENDING_APPROVAL ──approve──▶ APPROVED ──(scheduler)──▶ PUBLISHING ──▶ PUBLISHED
//     ▲                 │    ▲   │                    │
//     │ revise        reject │  edit (HOD)          edit ─────▶ back to PENDING_APPROVAL
//     └──── REJECTED ◀──┘    └───┘                            (an edit voids the approval)
//
// There is deliberately NO edge into PUBLISHING from anywhere except APPROVED,
// and the publisher re-checks `approved_by` at publish time as a second lock.
// Pure functions only — trivially unit-testable.

import type { CbRole } from "../roles";

export const CIRCULAR_STATUSES = ["DRAFT", "PENDING_APPROVAL", "APPROVED", "PUBLISHING", "PUBLISHED", "REJECTED"] as const;
export type CircularStatus = (typeof CIRCULAR_STATUSES)[number];

export const CIRCULAR_ACTIONS = ["submit", "edit", "approve", "reject", "revise", "claim_publish", "publish", "publish_failed"] as const;
export type CircularAction = (typeof CIRCULAR_ACTIONS)[number];

const TRANSITIONS: Record<CircularStatus, Partial<Record<CircularAction, CircularStatus>>> = {
  DRAFT: { submit: "PENDING_APPROVAL", edit: "DRAFT" },
  PENDING_APPROVAL: { edit: "PENDING_APPROVAL", approve: "APPROVED", reject: "REJECTED" },
  APPROVED: { edit: "PENDING_APPROVAL", claim_publish: "PUBLISHING" },
  PUBLISHING: { publish: "PUBLISHED", publish_failed: "APPROVED" },
  PUBLISHED: {},
  REJECTED: { revise: "DRAFT" },
};

export function nextStatus(from: CircularStatus, action: CircularAction): CircularStatus | null {
  return TRANSITIONS[from]?.[action] ?? null;
}

export function availableActions(status: CircularStatus): CircularAction[] {
  return Object.keys(TRANSITIONS[status] ?? {}) as CircularAction[];
}

export interface ActorRef {
  id: string;
  role: CbRole;
  department: string | null;
}

export interface CircularRef {
  status: CircularStatus;
  requestedBy: string;
  department: string;
}

export type Decision = { ok: true; to: CircularStatus } | { ok: false; status: 403 | 409; reason: string };

/** An HOD reviews circulars for their own department, plus college-wide ("ALL") ones. */
export function hodCovers(actor: ActorRef, circular: CircularRef): boolean {
  return actor.role === "hod" && (circular.department === "ALL" || circular.department === actor.department);
}

/**
 * Can `actor` perform `action` on `circular` right now?
 * 409 = the action is not valid in this state; 403 = valid, but not for you.
 */
export function decide(action: CircularAction, circular: CircularRef, actor: ActorRef | "system"): Decision {
  const to = nextStatus(circular.status, action);
  if (!to) {
    return { ok: false, status: 409, reason: `Cannot ${action} a circular that is ${circular.status}.` };
  }

  if (action === "claim_publish" || action === "publish" || action === "publish_failed") {
    return actor === "system" ? { ok: true, to } : { ok: false, status: 403, reason: "Only the scheduler publishes." };
  }
  if (actor === "system") return { ok: false, status: 403, reason: "The scheduler cannot make editorial changes." };

  const isRequester = actor.id === circular.requestedBy;

  switch (action) {
    case "submit":
    case "revise":
      return isRequester ? { ok: true, to } : { ok: false, status: 403, reason: "Only the staff member who requested it can do this." };

    case "edit":
      if (circular.status === "DRAFT") {
        return isRequester ? { ok: true, to } : { ok: false, status: 403, reason: "Only the requester edits a draft." };
      }
      // Pending or approved: editing is part of review, so it is the HOD's call.
      return hodCovers(actor, circular)
        ? { ok: true, to }
        : { ok: false, status: 403, reason: "Only the HOD of this department can edit a circular under review." };

    case "approve":
    case "reject":
      if (!hodCovers(actor, circular)) {
        return { ok: false, status: 403, reason: "Only the HOD of this department can approve or reject." };
      }
      if (isRequester) {
        return { ok: false, status: 403, reason: "You cannot approve a circular you requested yourself." };
      }
      return { ok: true, to };
  }
  return { ok: false, status: 409, reason: "Unknown action." };
}
