// CampusBridge roles and permissions (R4).
//
// Four roles, as the Phase-2 spec requires: student, staff, HOD, admin.
// Authorization is a matrix of named permissions, so every API route asks the
// same question the same way — `allowed(role, "circular.review")` — instead of
// scattering `role === "hod"` checks around the code. A wrong role gets 403.

export const CB_ROLES = ["student", "staff", "hod", "admin"] as const;
export type CbRole = (typeof CB_ROLES)[number];

export function isCbRole(value: unknown): value is CbRole {
  return typeof value === "string" && (CB_ROLES as readonly string[]).includes(value);
}

export const PERMISSIONS = {
  /** Ask the AI to draft a circular. */
  "circular.request": ["staff", "hod", "admin"],
  /** See circulars that are not yet published (staff: own; hod: own department; admin: all). */
  "circular.viewDrafts": ["staff", "hod", "admin"],
  /** Approve, edit or reject a pending circular. Deliberately HOD only. */
  "circular.review": ["hod"],
  /** Push an approved circular out now instead of waiting for its scheduled time. */
  "circular.publishNow": ["hod", "admin"],
  /** Own ranked opportunity list. */
  "opportunity.viewOwn": ["student"],
  /** A mentor looking at a student's matches. */
  "opportunity.viewAny": ["staff", "hod", "admin"],
  "opportunity.save": ["student"],
  /** Pull the external feeds again. */
  "opportunity.ingest": ["admin"],
  "resume.score": ["student"],
  "audit.read": ["admin"],
  "users.read": ["admin"],
  "scheduler.run": ["admin"],
  "telegram.link": ["student", "staff", "hod"],
  "notifications.read": ["student", "staff", "hod", "admin"],
} as const satisfies Record<string, readonly CbRole[]>;

export type Permission = keyof typeof PERMISSIONS;

export function allowed(role: CbRole | null | undefined, permission: Permission): boolean {
  if (!role) return false;
  return (PERMISSIONS[permission] as readonly CbRole[]).includes(role);
}

export function permissionsFor(role: CbRole): Permission[] {
  return (Object.keys(PERMISSIONS) as Permission[]).filter((p) => allowed(role, p));
}

export const CB_DEPARTMENTS = ["CSE", "AIML", "AIDS", "ECE", "EEE", "MECH", "CIVIL", "MBA", "MCA", "ALL"] as const;
export type CbDepartment = (typeof CB_DEPARTMENTS)[number];
