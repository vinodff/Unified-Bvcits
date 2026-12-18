// User repository. The ONLY place cb_users is read, and the mappers here are
// whitelists: a new sensitive column added to the table stays private until
// someone deliberately adds it to a mapper.

import type { Db } from "./db";
import { iso } from "./db";
import { isCbRole, type CbRole } from "@/shared/campusbridge/roles";

/** What any API response may contain about a user. No phone, roll number, password or chat id. */
export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  role: CbRole;
  department: string | null;
  studyYear: number | null;
  preferredLang: string;
}

/** Matching needs skills/interests; still nothing sensitive. */
export interface StudentProfile extends PublicUser {
  skills: string[];
  interests: string[];
  telegramLinked: boolean;
}

interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  role: string;
  department: string | null;
  study_year: number | null;
  skills: string[] | null;
  interests: string[] | null;
  preferred_lang: string;
  telegram_chat_id: string | null;
  created_at: unknown;
}

const COLUMNS =
  "id, email, password_hash, full_name, role, department, study_year, skills, interests, preferred_lang, telegram_chat_id, created_at";

export function toPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: isCbRole(row.role) ? row.role : "student",
    department: row.department,
    studyYear: row.study_year,
    preferredLang: row.preferred_lang,
  };
}

export function toStudentProfile(row: UserRow): StudentProfile {
  return {
    ...toPublicUser(row),
    skills: row.skills ?? [],
    interests: row.interests ?? [],
    telegramLinked: Boolean(row.telegram_chat_id),
  };
}

/** Internal record used by auth only — carries the hash, never leaves the server. */
export interface UserWithSecret {
  user: PublicUser;
  passwordHash: string;
  telegramChatId: string | null;
}

export async function findUserForLogin(db: Db, email: string): Promise<UserWithSecret | null> {
  const rows = await db.query<UserRow>(`select ${COLUMNS} from cb_users where lower(email) = lower($1)`, [email]);
  const row = rows[0];
  return row ? { user: toPublicUser(row), passwordHash: row.password_hash, telegramChatId: row.telegram_chat_id } : null;
}

export async function getUserById(db: Db, id: string): Promise<PublicUser | null> {
  if (!isUuid(id)) return null;
  const rows = await db.query<UserRow>(`select ${COLUMNS} from cb_users where id = $1`, [id]);
  return rows[0] ? toPublicUser(rows[0]) : null;
}

export async function getStudentProfile(db: Db, id: string): Promise<StudentProfile | null> {
  if (!isUuid(id)) return null;
  const rows = await db.query<UserRow>(`select ${COLUMNS} from cb_users where id = $1 and role = 'student'`, [id]);
  return rows[0] ? toStudentProfile(rows[0]) : null;
}

export async function listStudents(db: Db): Promise<StudentProfile[]> {
  const rows = await db.query<UserRow>(`select ${COLUMNS} from cb_users where role = 'student' order by full_name`);
  return rows.map(toStudentProfile);
}

export async function listUsers(db: Db): Promise<(PublicUser & { createdAt: string | null })[]> {
  const rows = await db.query<UserRow>(`select ${COLUMNS} from cb_users order by role, full_name`);
  return rows.map((r) => ({ ...toPublicUser(r), createdAt: iso(r.created_at) }));
}

/** Telegram chat id for notifications. Server-internal; never serialised. */
export async function getTelegramChatId(db: Db, userId: string): Promise<string | null> {
  const rows = await db.query<{ telegram_chat_id: string | null }>(
    "select telegram_chat_id from cb_users where id = $1",
    [userId],
  );
  return rows[0]?.telegram_chat_id ?? null;
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
