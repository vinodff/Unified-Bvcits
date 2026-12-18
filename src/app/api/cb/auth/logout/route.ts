import { apiRoute, jsonResponse, requireUser } from "@/backend/campusbridge/api";
import { writeAudit } from "@/backend/campusbridge/audit";
import { clearSessionCookie } from "@/backend/campusbridge/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const POST = apiRoute({ access: "authenticated" }, async (ctx) => {
  const user = requireUser(ctx);
  await writeAudit(ctx.db, { actor: { id: user.id, email: user.email, role: user.role }, action: "auth.logout", ip: ctx.ip });
  return jsonResponse({ ok: true }, 200, { "Set-Cookie": clearSessionCookie() });
});
