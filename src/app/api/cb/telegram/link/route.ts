import { randomInt } from "node:crypto";
import { apiRoute, requireUser } from "@/backend/campusbridge/api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** A 6-digit, 10-minute code; send `/link <code>` to the bot to receive reminders on Telegram. */
export const POST = apiRoute({ access: "telegram.link", rateLimit: "write" }, async (ctx) => {
  const user = requireUser(ctx);
  const code = String(randomInt(100000, 1000000));
  await ctx.db.query("delete from cb_telegram_links where user_id = $1", [user.id]);
  await ctx.db.query("insert into cb_telegram_links (code, user_id, expires_at) values ($1, $2, now() + interval '10 minutes')", [code, user.id]);
  return { code, expiresInMinutes: 10, botUsername: process.env.TELEGRAM_BOT_USERNAME ?? null };
});
