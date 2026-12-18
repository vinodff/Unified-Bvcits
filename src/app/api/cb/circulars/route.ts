import { apiRoute, requireUser } from "@/backend/campusbridge/api";
import { listCirculars, pendingFor, requestCircular } from "@/backend/campusbridge/circulars/service";
import { CIRCULAR_STATUSES, type CircularStatus } from "@/shared/campusbridge/circulars/state";
import { circularRequestSchema } from "@/backend/campusbridge/validation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// The AI draft has a 25 s budget; give the route room above it.
export const maxDuration = 60;

/** GET /api/cb/circulars?status=PENDING_APPROVAL&mine=pending — what this user may see. */
export const GET = apiRoute({ access: "circular.viewDrafts", rateLimit: "read" }, async (ctx) => {
  const user = requireUser(ctx);
  const url = new URL(ctx.req.url);
  if (url.searchParams.get("queue") === "review" && user.role === "hod") {
    return { circulars: await pendingFor(ctx.db, user) };
  }
  const s = url.searchParams.get("status");
  const status = s && (CIRCULAR_STATUSES as readonly string[]).includes(s) ? (s as CircularStatus) : undefined;
  return { circulars: await listCirculars(ctx.db, user, { status }) };
});

/** POST /api/cb/circulars — staff request; the AI drafts it in the college format. */
export const POST = apiRoute({ access: "circular.request", rateLimit: "circularRequest", body: circularRequestSchema }, async (ctx) => {
  const user = requireUser(ctx);
  const circular = await requestCircular(ctx.db, user, ctx.body, { ip: ctx.ip });
  return { circular };
});
