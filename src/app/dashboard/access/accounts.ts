import "server-only";
import { randomUUID } from "node:crypto";
import { getServiceClient } from "@/backend/auth/server";
import { DEPARTMENT_OPTIONS, isUserRole } from "@/shared/auth/roles";
import { bridgeDb } from "@/backend/bridge/db";
import { BridgeError } from "@/shared/bridge/shared";

export function accountId(value: unknown) {
  if (typeof value !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)) {
    throw new BridgeError(400, "Invalid account.");
  }
  return value.toLowerCase();
}

// A role change and a department change span Auth and Postgres. Serialize
// changes per account across app workers without holding a SQLite write lock.
export async function changeAccount<T>(id: string, change: () => Promise<T>): Promise<T> {
  const db = bridgeDb();
  db.exec("CREATE TABLE IF NOT EXISTS account_locks (id TEXT PRIMARY KEY, token TEXT, expires INTEGER)");
  const now = Date.now();
  const token = randomUUID();
  const acquired = db.prepare(
    "INSERT INTO account_locks VALUES (?,?,?) ON CONFLICT(id) DO UPDATE " +
    "SET token=excluded.token, expires=excluded.expires WHERE account_locks.expires <= ?"
  ).run(id, token, now + 120_000, now);
  if (!acquired.changes) throw new BridgeError(409, "Another administrator is updating this account. Try again.");
  try {
    return await change();
  } finally {
    db.prepare("DELETE FROM account_locks WHERE id=? AND token=?").run(id, token);
  }
}

export async function account(id: string) {
  const { data, error } = await getServiceClient().from("profiles")
    .select("role,is_active").eq("id", id).maybeSingle();
  if (error) throw new BridgeError(502, "Could not verify the account.");
  if (!data || !isUserRole(data.role)) throw new BridgeError(404, "Account not found.");
  return { role: data.role, active: data.is_active === true };
}

export function validDepartment(value: unknown): value is string {
  return typeof value === "string" && DEPARTMENT_OPTIONS.some(d => d === value);
}

export async function writeAssignment(id: string, role: "staff" | "hod" | null, department: string | null) {
  const { error } = await getServiceClient().auth.admin.updateUserById(id, {
    app_metadata: { campus_role: role, campus_department: department },
  });
  if (error) throw new BridgeError(502, "Could not update campus access.");
}
