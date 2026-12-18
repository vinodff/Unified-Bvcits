import { apiRoute } from "@/backend/campusbridge/api";
import { listAudit } from "@/backend/campusbridge/audit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Admin only. Who did what, when — and every denied or rate-limited attempt. */
export const GET = apiRoute({ access: "audit.read", rateLimit: "read" }, async ({ db, req }) => {
  const url = new URL(req.url);
  const action = url.searchParams.get("action") || undefined;
  const limit = Number(url.searchParams.get("limit") ?? 100) || 100;
  return { entries: await listAudit(db, { action, limit }) };
});
