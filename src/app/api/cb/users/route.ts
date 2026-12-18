import { apiRoute } from "@/backend/campusbridge/api";
import { listUsers } from "@/backend/campusbridge/users";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Admin only, and even then: no password hashes, phones, roll numbers or chat ids. */
export const GET = apiRoute({ access: "users.read", rateLimit: "read" }, async ({ db }) => ({ users: await listUsers(db) }));
