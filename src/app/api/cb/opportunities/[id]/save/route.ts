import { apiRoute, requireUser } from "@/backend/campusbridge/api";
import { setSaved } from "@/backend/campusbridge/opportunities/service";
import { saveSchema } from "@/backend/campusbridge/validation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const POST = apiRoute({ access: "opportunity.save", rateLimit: "write", body: saveSchema }, async (ctx) => {
  const user = requireUser(ctx);
  const { id } = ctx.params as { id: string };
  await setSaved(ctx.db, user, id, ctx.body.saved);
  return { ok: true, saved: ctx.body.saved };
});
