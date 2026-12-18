import { apiRoute, requireUser } from "@/backend/campusbridge/api";
import { matchesForStudent } from "@/backend/campusbridge/opportunities/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/cb/opportunities            → a student's own ranked list
 * GET /api/cb/opportunities?studentId= → a mentor (staff/HOD/admin) viewing a student
 * A student asking for someone else's list gets 403.
 */
export const GET = apiRoute({ access: "authenticated", rateLimit: "read" }, async (ctx) => {
  const user = requireUser(ctx);
  const url = new URL(ctx.req.url);
  const studentId = url.searchParams.get("studentId") ?? user.id;
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 20) || 20, 1), 50);
  return matchesForStudent(ctx.db, user, studentId, { limit });
});
