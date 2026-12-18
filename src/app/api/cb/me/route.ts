import { apiRoute, requireUser } from "@/backend/campusbridge/api";
import { permissionsFor } from "@/shared/campusbridge/roles";
import { getStudentProfile } from "@/backend/campusbridge/users";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const GET = apiRoute({ access: "authenticated", rateLimit: "read" }, async (ctx) => {
  const user = requireUser(ctx);
  const profile = user.role === "student" ? await getStudentProfile(ctx.db, user.id) : null;
  return { user, permissions: permissionsFor(user.role), profile };
});
