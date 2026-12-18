// Telegram Bot API client + outbox.
//
// LIVE when TELEGRAM_BOT_TOKEN (and, for the channel, TELEGRAM_CHANNEL_ID) are
// set; otherwise SANDBOX: the message is written to cb_outbox and shown in the
// admin console, clearly labelled, instead of pretending it was sent.
// Every send — live or sandbox, success or failure — lands in cb_outbox.

import { telegramConfig } from "./config";
import type { Db } from "./db";
import { iso } from "./db";

export interface SendResult {
  ok: boolean;
  mode: "live" | "sandbox";
  error?: string;
  messageId?: number;
}

export async function sendTelegram(
  db: Db,
  msg: { chatId: string; text: string; refType?: string; refId?: string },
  fetchImpl: typeof fetch = fetch,
): Promise<SendResult> {
  const { botToken } = telegramConfig();
  let result: SendResult;

  if (!botToken || !msg.chatId) {
    result = { ok: true, mode: "sandbox" };
  } else {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8_000);
    try {
      const res = await fetchImpl(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: msg.chatId, text: msg.text, parse_mode: "HTML", disable_web_page_preview: true }),
      });
      const payload = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string; result?: { message_id?: number } };
      result = payload.ok
        ? { ok: true, mode: "live", messageId: payload.result?.message_id }
        : { ok: false, mode: "live", error: payload.description ?? `HTTP ${res.status}` };
    } catch (err) {
      // Never include the URL in errors: it contains the bot token.
      result = { ok: false, mode: "live", error: err instanceof Error && err.name === "AbortError" ? "timeout" : "network error" };
    } finally {
      clearTimeout(timer);
    }
  }

  await db.query(
    `insert into cb_outbox (channel, target, text, mode, status, error, ref_type, ref_id)
     values ('telegram', $1, $2, $3, $4, $5, $6, $7)`,
    [maskTarget(msg.chatId), msg.text, result.mode, result.ok ? "sent" : "failed", result.error ?? null, msg.refType ?? null, msg.refId ?? null],
  );
  return result;
}

/** Chat ids identify people; the outbox keeps only a masked form. Channel @names stay readable. */
function maskTarget(chatId: string): string {
  if (!chatId) return "(none)";
  if (chatId.startsWith("@")) return chatId;
  return chatId.length > 4 ? `***${chatId.slice(-4)}` : "***";
}

export async function listOutbox(db: Db, limit = 50) {
  const rows = await db.query<Record<string, unknown>>(
    "select id, at, channel, target, text, mode, status, error, ref_type, ref_id from cb_outbox order by at desc, id desc limit $1",
    [Math.min(Math.max(limit, 1), 200)],
  );
  return rows.map((r) => ({
    id: Number(r.id),
    at: iso(r.at),
    channel: String(r.channel),
    target: String(r.target),
    text: String(r.text),
    mode: String(r.mode),
    status: String(r.status),
    error: (r.error as string) ?? null,
    refType: (r.ref_type as string) ?? null,
    refId: (r.ref_id as string) ?? null,
  }));
}
