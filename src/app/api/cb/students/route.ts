import { apiRoute } from "@/backend/campusbridge/api";
import { listStudents } from "@/backend/campusbridge/users";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Mentors pick a student to view matches for. Public fields only — no phone or roll number. */
export const GET = apiRoute({ access: "opportunity.viewAny", rateLimit: "read" }, async ({ db }) => ({ students: await listStudents(db) }));
