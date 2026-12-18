import { apiRoute, requireUser } from "@/backend/campusbridge/api";
import { approveCircular } from "@/backend/campusbridge/circulars/service";
import { approveSchema } from "@/backend/campusbridge/validation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** HOD only — any other role gets 403 from the wrapper before this runs. */
export const POST = apiRoute({ access: "circular.review", rateLimit: "write", body: approveSchema }, async (ctx) => {
  const user = requireUser(ctx);
  const { id } = ctx.params as { id: string };
  return { circular: await approveCircular(ctx.db, user, id, ctx.body) };
});
