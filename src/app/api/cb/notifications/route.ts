import { apiRoute, requireUser } from "@/backend/campusbridge/api";
import { listNotifications } from "@/backend/campusbridge/opportunities/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const GET = apiRoute({ access: "notifications.read", rateLimit: "read" }, async (ctx) => {
  const user = requireUser(ctx);
  return { notifications: await listNotifications(ctx.db, user.id) };
});
