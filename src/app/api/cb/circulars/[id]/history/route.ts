import { apiRoute } from "@/backend/campusbridge/api";
import { getHistory } from "@/backend/campusbridge/circulars/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Every request, AI draft, edit (with before/after), approval and publish — with user and time. */
export const GET = apiRoute({ access: "circular.viewDrafts", rateLimit: "read" }, async ({ db, user, params }) => {
  const { id } = params as { id: string };
  return { events: await getHistory(db, user, id) };
});
