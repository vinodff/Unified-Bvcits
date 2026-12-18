import { apiRoute, requireUser } from "@/backend/campusbridge/api";
import { editCircular, getCircular } from "@/backend/campusbridge/circulars/service";
import { availableActions } from "@/shared/campusbridge/circulars/state";
import { circularEditSchema } from "@/backend/campusbridge/validation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
type P = { id: string };

/** Published circulars are public; drafts only for the people allowed to see them (else 404). */
export const GET = apiRoute<undefined, P>({ access: "public", rateLimit: "read" }, async ({ db, user, params }) => {
  const circular = await getCircular(db, user, params.id);
  return { circular, actions: availableActions(circular.status) };
});

/** Edit subject/body/schedule. Requester edits drafts; the HOD edits during review. */
export const PATCH = apiRoute({ access: "circular.viewDrafts", rateLimit: "write", body: circularEditSchema }, async (ctx) => {
  const user = requireUser(ctx);
  const { id } = ctx.params as P;
  return { circular: await editCircular(ctx.db, user, id, ctx.body) };
});
