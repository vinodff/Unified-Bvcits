#!/usr/bin/env node
// npm run cb:telegram — runs the CampusBridge Telegram bot on your laptop.
//
// Telegram normally PUSHES messages to a public webhook URL, which a laptop at a
// hackathon does not have. This script long-polls Telegram instead and forwards
// each update to the app's own webhook (http://localhost:3000/api/cb/telegram/webhook)
// with the shared secret, so the exact same code path answers in both setups.
//
// Needs in .env.local:  TELEGRAM_BOT_TOKEN (from @BotFather), TELEGRAM_WEBHOOK_SECRET
// Production instead:   node scripts/campusbridge-telegram-bot.mjs --set-webhook https://your.domain

import { existsSync, readFileSync } from "node:fs";

function loadEnv(file) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
loadEnv(".env.local");
loadEnv(".env");

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const SECRET = process.env.TELEGRAM_WEBHOOK_SECRET;
const APP = process.env.CB_URL || "http://localhost:3000";
if (!TOKEN || !SECRET) {
  console.error("Set TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET in .env.local first (see docs/CAMPUSBRIDGE.md).");
  process.exit(1);
}
const api = (method, body) =>
  fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  }).then((r) => r.json());

const setIdx = process.argv.indexOf("--set-webhook");
if (setIdx > 0) {
  const base = process.argv[setIdx + 1];
  if (!base?.startsWith("https://")) {
    console.error("Usage: --set-webhook https://your.public.domain");
    process.exit(1);
  }
  const r = await api("setWebhook", { url: `${base.replace(/\/$/, "")}/api/cb/telegram/webhook`, secret_token: SECRET, allowed_updates: ["message"] });
  console.log(r.ok ? "Webhook set. Telegram will now push messages to your server." : `Failed: ${r.description}`);
  process.exit(r.ok ? 0 : 1);
}

const me = await api("getMe");
if (!me.ok) {
  console.error(`Telegram rejected the token: ${me.description}`);
  process.exit(1);
}
await api("deleteWebhook", { drop_pending_updates: false });
console.log(`@${me.result.username} is listening. Forwarding messages to ${APP}. Ctrl+C to stop.`);

let offset = 0;
for (;;) {
  try {
    const r = await api("getUpdates", { offset, timeout: 30, allowed_updates: ["message"] });
    for (const update of r.result ?? []) {
      offset = update.update_id + 1;
      const res = await fetch(`${APP}/api/cb/telegram/webhook`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Telegram-Bot-Api-Secret-Token": SECRET },
        body: JSON.stringify(update),
      });
      console.log(`${new Date().toLocaleTimeString()} message ${update.update_id} → ${res.status}`);
    }
  } catch (err) {
    console.error("poll failed, retrying in 3 s:", err instanceof Error ? err.message : err);
    await new Promise((r) => setTimeout(r, 3000));
  }
}
