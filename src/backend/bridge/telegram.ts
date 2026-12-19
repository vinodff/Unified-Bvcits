import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { answerCampus } from "../../shared/bridge/ask";
import { audit, bridgeDb, transaction, withinLimit } from "./db";
import { BridgeError, tri } from "../../shared/bridge/shared";
import { officialCollegeSources, portalPublicOrigin } from "../../shared/bridge/public-sources";

export function telegramLive() {
  return process.env.CAMPUS_TELEGRAM_MODE === "live";
}

export function authorizedBot(header: string | null) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!telegramLive() || !header || !secret || secret.length < 24) return false;
  const hash = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(hash(header), hash(secret));
}

export function botReply(query: unknown) {
  if (typeof query !== "string" || query.length > 400 || !/\p{L}/u.test(query)) {
    throw new BridgeError(400, "Invalid question.");
  }
  if (query === "/start" || query === "/help") {
    return "Ask about BVCITS fees, courses or bus routes.\nఫీజులు, కోర్సులు లేదా బస్సుల గురించి అడగండి.\nशुल्क, पाठ्यक्रम या बसों के बारे में पूछें।";
  }
  const answer = answerCampus(query);
  const base = portalPublicOrigin(process.env.CAMPUS_PUBLIC_URL);
  const links = new Map<string, string>();
  for (const citation of answer.citations) {
    const href = citation.url.startsWith("https://") ? citation.url
      : base ? new URL(citation.url, base).href : officialCollegeSources[citation.url];
    if (!href) continue;
    links.set(href, citation.url.startsWith("/") && !base
      ? tri(answer.language, "Official college reference", "కళాశాల అధికారిక సమాచారం", "कॉलेज का आधिकारिक संदर्भ")
      : citation.title);
  }
  return [answer.answer, ...Array.from(links, ([href, title]) => title + " · " + href)].join("\n").slice(0, 4000);
}

// Telegram accepts a sendMessage method response to a webhook. Ignore bot,
// group and non-text updates. Keep only short-lived hashes for throttling.
export function handleUpdate(update: Record<string,unknown>) {
  const message = update.message as { chat?: { id?: number; type?: string }; text?: string; from?: { is_bot?: boolean } } | undefined;
  const chat = message?.chat;
  if (!Number.isSafeInteger(update.update_id) || !Number.isSafeInteger(chat?.id) ||
    chat?.type !== "private" || message?.from?.is_bot || typeof message?.text !== "string") return {};
  const id = createHash("sha256").update(process.env.TELEGRAM_WEBHOOK_SECRET + "/" + chat.id).digest("hex");
  if (!withinLimit("bot/" + id, 15)) throw new BridgeError(429, "Wait before asking again.");
  const text = botReply(message.text);
  if (!withinLimit("update/" + update.update_id, 1)) return {};
  return { method: "sendMessage", chat_id: chat.id, text };
}

async function send(message: string, department: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  // A department's circular must never be forwarded to another department.
  // College-wide reminders ("ALL") go to the students channel, or the main channel when there is one channel.
  const destination = process.env["TELEGRAM_CHAT_ID_" + department.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/_$/, "")] ||
    (department === "ALL" ? process.env.TELEGRAM_CHAT_ID_STUDENTS || process.env.TELEGRAM_CHAT_ID : undefined) ||
    (department === process.env.CAMPUS_TELEGRAM_DEPARTMENT ? process.env.TELEGRAM_CHAT_ID : undefined);
  if (!token || !destination) throw new Error("Missing route");
  const response = await fetch("https://api.telegram.org/bot" + token + "/sendMessage", {
    method: "POST", redirect: "error", headers: {"Content-Type":"application/json"},
    body: JSON.stringify({chat_id:destination, text:message}),
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok || (await response.json()).ok !== true) throw new Error("Delivery failed");
}

export async function deliverDue(now = new Date()) {
  const db = bridgeDb();
  const live = telegramLive();
  const channel = live ? "telegram" : "sandbox";
  const due = db.prepare(`SELECT o.key,o.message,o.attempts,r.department FROM bridge_outbox o
    LEFT JOIN bridge_routes r ON r.key=o.key
    WHERE o.delivered IS NULL AND o.next_try<=? AND coalesce(r.channel,'sandbox')=?
    ORDER BY o.created LIMIT 10`).all(now.getTime(),channel);
  let delivered = 0;
  for (const row of due) {
    // Claim one row at a time, allowing a crashed worker's lease to expire.
    const claimed = db.prepare(`UPDATE bridge_outbox SET next_try=?, attempts=attempts+1
      WHERE key=? AND delivered IS NULL AND next_try<=?`).run(Date.now()+60_000,row.key,now.getTime());
    if (!claimed.changes) continue;
    const message = String(row.message);
    const department = String(row.department);
    try {
      if (live) await send(message, department);
    } catch {
      const backoff = Math.min(3_600_000, 30_000 * 2 ** Number(row.attempts));
      db.prepare("UPDATE bridge_outbox SET next_try=? WHERE key=?").run(now.getTime()+backoff,row.key);
      audit(null,"telegram.retry",String(row.key));
      continue;
    }
    transaction(() => {
      db.prepare("UPDATE bridge_outbox SET delivered=?,channel=? WHERE key=?").run(now.toISOString(),channel,row.key);
      audit(null,"telegram."+channel,String(row.key));
    });
    delivered++;
  }
  return delivered;
}

async function botCall(method: string, body: Record<string, unknown>, timeoutMs: number) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  const response = await fetch("https://api.telegram.org/bot" + token + "/" + method, {
    method: "POST", redirect: "error", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs),
  });
  // Never log the response body or URL: both can carry the bot token.
  const data = await response.json().catch(() => null) as { ok?: boolean; result?: unknown } | null;
  if (!response.ok || data?.ok !== true) throw new Error(`Telegram ${method} failed (HTTP ${response.status})`);
  return data.result;
}

/**
 * Long polling for a local demo, where Telegram cannot reach a webhook on localhost.
 * Returns the next offset. Each update is answered by the same handler as the webhook.
 */
export async function pollTelegram(offset: number, waitSeconds = 25): Promise<number> {
  if (!telegramLive()) return offset;
  const updates = await botCall("getUpdates", { offset, timeout: waitSeconds, allowed_updates: ["message"] },
    (waitSeconds + 10) * 1000) as Record<string, unknown>[];
  let next = offset;
  for (const update of Array.isArray(updates) ? updates : []) {
    if (Number.isSafeInteger(update.update_id)) next = Math.max(next, Number(update.update_id) + 1);
    let reply: Record<string, unknown>;
    try {
      reply = handleUpdate(update);
    } catch (error) {
      const chat = (update.message as { chat?: { id?: number } } | undefined)?.chat?.id;
      if (!(error instanceof BridgeError) || !Number.isSafeInteger(chat)) continue;
      reply = { method: "sendMessage", chat_id: chat, text: error.status === 429
        ? "Please wait a minute before asking again. / ఒక నిమిషం ఆగి మళ్లీ అడగండి."
        : "Send a question in English, Telugu or Hindi. / ప్రశ్నను తెలుగులో అడగండి." };
    }
    if (reply.method !== "sendMessage") continue;
    try {
      await botCall("sendMessage", { chat_id: reply.chat_id, text: reply.text }, 10_000);
      audit(null, "telegram.reply", "bot");
    } catch { audit(null, "telegram.reply_failed", "bot"); }
  }
  return next;
}

/** Polling and a webhook cannot both be active for one bot. */
export async function usePolling() {
  if (telegramLive()) await botCall("deleteWebhook", { drop_pending_updates: false }, 10_000);
}
