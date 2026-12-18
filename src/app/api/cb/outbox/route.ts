import { apiRoute } from "@/backend/campusbridge/api";
import { telegramLive } from "@/backend/campusbridge/config";
import { listOutbox } from "@/backend/campusbridge/telegram";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const GET = apiRoute({ access: "audit.read", rateLimit: "read" }, async ({ db }) => ({
  telegramLive: telegramLive(),
  messages: await listOutbox(db, 50),
}));
