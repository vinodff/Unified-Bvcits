// Demo seed — runs once, when cb_users is empty.
//
// All people here are FICTIONAL demo accounts (example.com addresses, obviously
// fake phone/roll numbers) — the hackathon rules forbid real personal data.
// The phone and roll numbers exist only to prove they never leave the server.

import { hashPassword } from "./auth";
import type { Db } from "./db";
import { log } from "./redact";
import { upsertItems } from "./opportunities/ingest";
import { curatedFeed } from "./opportunities/feeds/curated";

export const DEMO_PASSWORD_DEFAULT = "CampusBridge@2026";

export function demoPassword(): string {
  return process.env.CB_DEMO_PASSWORD || DEMO_PASSWORD_DEFAULT;
}

export interface SeedUser {
  email: string;
  fullName: string;
  role: "student" | "staff" | "hod" | "admin";
  department: string | null;
  studyYear?: number;
  skills?: string[];
  interests?: string[];
  rollNo?: string;
  phone?: string;
}

export const DEMO_USERS: SeedUser[] = [
  { email: "admin@example.com", fullName: "Campus Admin (demo)", role: "admin", department: null },
  { email: "hod.cse@example.com", fullName: "HOD – CSE (demo)", role: "hod", department: "CSE" },
  { email: "hod.ece@example.com", fullName: "HOD – ECE (demo)", role: "hod", department: "ECE" },
  { email: "staff.cse@example.com", fullName: "Faculty – CSE (demo)", role: "staff", department: "CSE" },
  { email: "staff.ece@example.com", fullName: "Faculty – ECE (demo)", role: "staff", department: "ECE" },
  {
    email: "ananya.cse@example.com", fullName: "Ananya K (demo student)", role: "student", department: "CSE", studyYear: 3,
    skills: ["javascript", "react", "html", "css", "python"], interests: ["build websites and web apps", "internships", "hackathons"],
    rollNo: "DEMO-CSE-301", phone: "+91 90000 00001",
  },
  {
    email: "ravi.ece@example.com", fullName: "Ravi T (demo student)", role: "student", department: "ECE", studyYear: 3,
    skills: ["arduino", "embedded c", "matlab"], interests: ["robotics and IoT projects", "competitions"],
    rollNo: "DEMO-ECE-305", phone: "+91 90000 00002",
  },
  {
    email: "sahithi.aiml@example.com", fullName: "Sahithi P (demo student)", role: "student", department: "AIML", studyYear: 2,
    skills: ["python", "pandas", "scikit-learn"], interests: ["machine learning", "data science competitions"],
    rollNo: "DEMO-AIML-212", phone: "+91 90000 00003",
  },
  {
    email: "karthik.mech@example.com", fullName: "Karthik M (demo student)", role: "student", department: "MECH", studyYear: 3,
    skills: ["solidworks", "autocad", "ansys"], interests: ["automobile design", "competitions"],
    rollNo: "DEMO-MECH-318", phone: "+91 90000 00004",
  },
  {
    email: "divya.cse@example.com", fullName: "Divya R (demo student)", role: "student", department: "CSE", studyYear: 2,
    skills: ["c++", "java", "data structures"], interests: ["competitive programming contests"],
    rollNo: "DEMO-CSE-207", phone: "+91 90000 00005",
  },
  {
    email: "imran.mba@example.com", fullName: "Imran S (demo student)", role: "student", department: "MBA", studyYear: 1,
    skills: ["excel", "communication"], interests: ["business case competitions", "scholarships"],
    rollNo: "DEMO-MBA-104", phone: "+91 90000 00006",
  },
];

export async function seedIfEmpty(db: Db, opts: { now?: Date } = {}): Promise<boolean> {
  const existing = await db.query<{ n: number }>("select count(*)::int as n from cb_users");
  if (Number(existing[0]?.n ?? 0) > 0) return false;

  for (const u of DEMO_USERS) {
    // A separate salt per account, even though the demo password is shared.
    const hash = await hashPassword(demoPassword());
    await db.query(
      `insert into cb_users (email, password_hash, full_name, role, department, study_year, skills, interests, roll_no, phone)
       values ($1, $2, $3, $4, $5, $6, $7::text[], $8::text[], $9, $10)
       on conflict (email) do nothing`,
      [u.email, hash, u.fullName, u.role, u.department, u.studyYear ?? null, u.skills ?? [], u.interests ?? [], u.rollNo ?? null, u.phone ?? null],
    );
  }

  try {
    const items = await curatedFeed.pull({ fetch, now: opts.now ?? new Date() });
    await upsertItems(db, items);
    await db.query("insert into cb_feed_runs (source, status, finished_at, fetched, upserted) values ('curated', 'ok', now(), $1, $1)", [items.length]);
  } catch (err) {
    log.warn("seed: curated sheet not loaded", { message: err instanceof Error ? err.message : String(err) });
  }

  log.info(`seeded ${DEMO_USERS.length} demo accounts (password from CB_DEMO_PASSWORD or the documented default)`);
  return true;
}
