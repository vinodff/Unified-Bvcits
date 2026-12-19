import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DEPARTMENT_OPTIONS } from "../../shared/auth/roles";

export type CollegeRecipient = { email: string; department: string; name?: string };

/** Reject ambiguous or invalid lists instead of guessing the department. */
export function parseCollegeRoster(input: unknown): CollegeRecipient[] {
  if (!Array.isArray(input)) throw new Error("Expected a college recipient list");
  const roster = new Map<string, CollegeRecipient>();
  for (const row of input) {
    const email = typeof row?.email === "string" ? row.email.trim().toLowerCase() : "";
    if (!/^[a-z0-9]{1,64}@bvcits\.edu\.in$/.test(email) || !DEPARTMENT_OPTIONS.includes(row.department) ||
        (row.name !== undefined && (typeof row.name !== "string" || row.name.length > 100))) {
      throw new Error("Invalid college recipient");
    }
    const existing = roster.get(email);
    if (existing && existing.department !== row.department) throw new Error("Conflicting departments");
    roster.set(email, { email, department: row.department, name: row.name?.trim() || existing?.name });
  }
  return [...roster.values()];
}

/** The local demo's private list must never apply to another Supabase project. */
export function collegeRoster(): CollegeRecipient[] {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL !== "http://127.0.0.1:54321") return [];
  try {
    const file = join(process.cwd(), ".data", "local-supabase", "circular-recipients.json");
    return parseCollegeRoster(JSON.parse(readFileSync(file, "utf8")));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      console.error("College circular delivery disabled. Check circular-recipients.json.");
    }
    return [];
  }
}
