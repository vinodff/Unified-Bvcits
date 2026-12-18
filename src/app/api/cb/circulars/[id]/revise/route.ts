import { apiRoute, requireUser } from "@/backend/campusbridge/api";
import { reviseCircular } from "@/backend/campusbridge/circulars/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const POST = apiRoute({ access: "circular.request", rateLimit: "write" }, async (ctx) => {
  const user = requireUser(ctx);
  const { id } = ctx.params as { id: string };
  return { circular: await reviseCircular(ctx.db, user, id) };
});
