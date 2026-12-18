import { timingSafeEqual } from "node:crypto";
import { jsonResponse } from "@/backend/campusbridge/api";
import { handleTelegramUpdate, type TelegramUpdate } from "@/backend/campusbridge/assistant/telegram-bot";
import { telegramConfig } from "@/backend/campusbridge/config";
import { getDb } from "@/backend/campusbridge/db";
import { checkRateLimit } from "@/backend/campusbridge/rate-limit";
import { log } from "@/backend/campusbridge/redact";
import { sendTelegram } from "@/backend/campusbridge/telegram";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function secretOk(req: Request): boolean {
  const expected = telegramConfig().webhookSecret;
  const got = req.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!expected) return false;
  const a = Buffer.from(got);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Telegram → CampusBridge. Telegram signs each call with the secret we registered
 * (setWebhook secret_token); anything without it is refused. Always answers 200 to
 * Telegram once authenticated, so a bad message is not retried forever.
 */
export async function POST(req: Request): Promise<Response> {
  if (!secretOk(req)) return jsonResponse({ error: "forbidden" }, 403);
  try {
    const update = (await req.json()) as TelegramUpdate;
    const chat = String(update.message?.chat?.id ?? "unknown");
    if (!checkRateLimit(`telegram:${chat}`, { limit: 20, windowMs: 60_000 }).ok) return jsonResponse({ ok: true, throttled: true });
    const db = await getDb();
    const reply = await handleTelegramUpdate(db, update);
    if (reply) await sendTelegram(db, { chatId: reply.chatId, text: reply.text, refType: "assistant" });
    return jsonResponse({ ok: true });
  } catch (err) {
    log.error("telegram webhook failed", { message: err instanceof Error ? err.message : String(err) });
    return jsonResponse({ ok: true });
  }
}
