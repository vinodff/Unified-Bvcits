import { apiRoute, requireUser } from "@/backend/campusbridge/api";
import { writeAudit } from "@/backend/campusbridge/audit";
import { feedHealth, runFeeds } from "@/backend/campusbridge/opportunities/ingest";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

export const GET = apiRoute({ access: "opportunity.ingest", rateLimit: "read" }, async ({ db }) => ({ feeds: await feedHealth(db) }));

/** Admin: pull Unstop, Devpost, RSS and the curated sheet now. */
export const POST = apiRoute({ access: "opportunity.ingest", rateLimit: "write" }, async (ctx) => {
  const user = requireUser(ctx);
  const runs = await runFeeds(ctx.db);
  await writeAudit(ctx.db, { actor: { id: user.id, email: user.email, role: user.role }, action: "opportunity.feeds_refreshed", details: { runs } });
  return { runs, feeds: await feedHealth(ctx.db) };
});
