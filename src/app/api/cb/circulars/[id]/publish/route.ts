import { apiRoute, requireUser } from "@/backend/campusbridge/api";
import { publishNow } from "@/backend/campusbridge/circulars/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Publish an APPROVED circular now instead of at its scheduled time. Unapproved → 409. */
export const POST = apiRoute({ access: "circular.publishNow", rateLimit: "write" }, async (ctx) => {
  const user = requireUser(ctx);
  const { id } = ctx.params as { id: string };
  return { circular: await publishNow(ctx.db, user, id) };
});
