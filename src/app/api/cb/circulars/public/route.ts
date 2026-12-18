import { apiRoute } from "@/backend/campusbridge/api";
import { listPublished } from "@/backend/campusbridge/circulars/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** The portal: published circulars, readable by anyone. */
export const GET = apiRoute({ access: "public", rateLimit: "read" }, async ({ db }) => ({ circulars: await listPublished(db, 50) }));
