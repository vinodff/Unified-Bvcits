import { timingSafeEqual } from "node:crypto";
import { apiRoute, jsonResponse, requireUser } from "@/backend/campusbridge/api";
import { writeAudit } from "@/backend/campusbridge/audit";
import { getDb } from "@/backend/campusbridge/db";
import { runSchedulerTick } from "@/backend/campusbridge/scheduler";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

function cronAuthorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const header = req.headers.get("authorization") ?? "";
  if (!secret || !header.startsWith("Bearer ")) return false;
  const a = Buffer.from(header.slice(7));
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

const adminTick = apiRoute({ access: "scheduler.run", rateLimit: "write" }, async (ctx) => {
  const user = requireUser(ctx);
  const result = await runSchedulerTick(ctx.db, new Date(), { refreshFeeds: new URL(ctx.req.url).searchParams.get("feeds") === "1" });
  await writeAudit(ctx.db, { actor: { id: user.id, email: user.email, role: user.role }, action: "scheduler.run", details: { ...result } });
  return { result };
});

/** POST with `Authorization: Bearer $CRON_SECRET` (external cron) or as an admin. */
export async function POST(req: Request): Promise<Response> {
  if (cronAuthorized(req)) {
    try {
      return jsonResponse({ result: await runSchedulerTick(await getDb()) });
    } catch {
      return jsonResponse({ error: "internal_error" }, 500);
    }
  }
  return adminTick(req, { params: Promise.resolve({}) });
}
