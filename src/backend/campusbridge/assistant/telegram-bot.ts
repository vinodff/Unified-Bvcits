// The campus assistant on Telegram (R3.4: works on web AND as a Telegram bot).
//
// One pure-ish handler for a Telegram "update", used by both
//   • POST /api/cb/telegram/webhook   (production, Telegram pushes updates)
//   • scripts/campusbridge-telegram-bot.mjs (local dev: long-polls Telegram and
//     forwards each update to the webhook — no public URL needed)
// Commands: /start, /help, /lang te|en|hi, /link <code>. Anything else is a question.

import { writeAudit } from "../audit";
import type { Db } from "../db";
import { answerQuestion, type AssistantAnswer } from "./answer";
import type { QueryLang } from "./glossary";

export interface TelegramUpdate {
  update_id?: number;
  message?: {
    message_id?: number;
    chat: { id: number | string; type?: string };
    from?: { id: number; language_code?: string };
    text?: string;
  };
}

export interface BotReply {
  chatId: string;
  text: string;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const WELCOME =
  "<b>CampusBridge · BVCITS assistant</b>\n" +
  "Ask me about fees, HODs, bus routes, placements, admissions or results — in English, తెలుగు or हिन्दी.\n\n" +
  "ఫీజులు, HODలు, బస్ రూట్లు, ప్లేస్‌మెంట్స్ గురించి తెలుగులో అడగండి.\n\n" +
  "Examples: <i>CSE ఫీజు ఎంత?</i> · <i>Who is the ECE HOD?</i>\n" +
  "Students: send <code>/link 123456</code> with the code from your CampusBridge profile to get deadline reminders here.";

export function formatAnswerForTelegram(a: AssistantAnswer): string {
  const lines = [escapeHtml(a.answer)];
  if (a.citations.length) {
    const label = a.lang === "te" ? "మూలాలు" : a.lang === "hi" ? "स्रोत" : "Sources";
    lines.push("", `<b>${label}:</b>`);
    for (const c of a.citations) {
      const href = c.href && URL.canParse(c.href) ? new URL(c.href) : null;
      const title = escapeHtml(c.title);
      const source = href?.origin === "https://bvcits.edu.in"
        ? '<a href="' + escapeHtml(href.href.replaceAll('"', "%22")) + '">' + title + "</a>" : title;
      lines.push("[" + c.n + "] " + source + " · " + escapeHtml(c.section));
    }
  }
  if (a.handoff) {
    lines.push("", `📞 <a href="${a.handoff.phoneHref}">${escapeHtml(a.handoff.phone)}</a> · ✉️ ${escapeHtml(a.handoff.email)}`);
  }
  return lines.join("\n").slice(0, 4000);
}

/** Links a Telegram chat to a CampusBridge account using a short-lived code. */
async function linkAccount(db: Db, chatId: string, code: string): Promise<string> {
  const rows = await db.query<{ user_id: string }>(
    "delete from cb_telegram_links where code = $1 and expires_at > now() returning user_id",
    [code],
  );
  if (!rows.length) return "That code is invalid or expired. Generate a new one in CampusBridge → Profile.";
  await db.query("update cb_users set telegram_chat_id = $2 where id = $1", [rows[0].user_id, chatId]);
  await writeAudit(db, { actor: { id: rows[0].user_id, email: null, role: null }, action: "telegram.linked", targetType: "user", targetId: rows[0].user_id });
  return "✅ Linked. You'll get deadline reminders and circular alerts here.";
}

export async function handleTelegramUpdate(db: Db, update: TelegramUpdate): Promise<BotReply | null> {
  const msg = update.message;
  const text = msg?.text?.trim();
  if (!msg || !text) return null;
  const chatId = String(msg.chat.id);

  if (/^\/(start|help)\b/i.test(text)) return { chatId, text: WELCOME };

  const link = /^\/link\s+(\d{6})\b/i.exec(text);
  if (link) return { chatId, text: await linkAccount(db, chatId, link[1]) };
  if (/^\/link\b/i.test(text)) return { chatId, text: "Usage: /link 123456 (get the code from CampusBridge → Profile)." };

  const langCmd = /^\/lang\s+(te|en|hi)\b/i.exec(text);
  if (langCmd) {
    const l = langCmd[1].toLowerCase();
    return { chatId, text: l === "te" ? "సరే, ఇకపై తెలుగులో అడగండి." : l === "hi" ? "ठीक है, हिन्दी में पूछिए।" : "OK — ask in English." };
  }
  if (text.startsWith("/")) return { chatId, text: "Unknown command. Try /help." };

  const answer = await answerQuestion(db, text.slice(0, 500), { budgetMs: 4_000 });
  return { chatId, text: formatAnswerForTelegram(answer) };
}

export type { QueryLang };
