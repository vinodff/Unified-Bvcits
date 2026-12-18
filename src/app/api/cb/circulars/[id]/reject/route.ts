import { apiRoute, requireUser } from "@/backend/campusbridge/api";
import { rejectCircular } from "@/backend/campusbridge/circulars/service";
import { rejectSchema } from "@/backend/campusbridge/validation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const POST = apiRoute({ access: "circular.review", rateLimit: "write", body: rejectSchema }, async (ctx) => {
  const user = requireUser(ctx);
  const { id } = ctx.params as { id: string };
  return { circular: await rejectCircular(ctx.db, user, id, ctx.body) };
});
