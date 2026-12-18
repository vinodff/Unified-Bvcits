// CampusBridge runtime configuration.
//
// Every secret is read from the environment (.env.local / docker-compose env),
// never from source. Nothing here is NEXT_PUBLIC_, so none of it can be
// inlined into a browser bundle.

import { randomBytes } from "node:crypto";

let ephemeralSecret: string | null = null;

/**
 * Secret used to sign session JWTs.
 *
 * In production a missing secret is a hard error. In development we fall back
 * to a per-process random secret (sessions die on restart) and say so loudly,
 * so a fresh clone still runs while nobody ships with a guessable key.
 */
export function jwtSecret(): Uint8Array {
  const configured = process.env.CB_JWT_SECRET;
  if (configured && configured.length >= 32) {
    return new TextEncoder().encode(configured);
  }
  if (process.env.NODE_ENV === "production" && process.env.CB_ALLOW_EPHEMERAL_SECRET !== "1") {
    throw new Error("CB_JWT_SECRET must be set (32+ chars) in production.");
  }
  if (!ephemeralSecret) {
    ephemeralSecret = randomBytes(48).toString("base64url");
    console.warn("[campusbridge] CB_JWT_SECRET not set — using a temporary secret; sessions reset on restart.");
  }
  return new TextEncoder().encode(ephemeralSecret);
}

export const SESSION_COOKIE = "cb_session";
export const SESSION_TTL_SECONDS = 8 * 60 * 60;

export function telegramConfig() {
  return {
    botToken: process.env.TELEGRAM_BOT_TOKEN || "",
    channelId: process.env.TELEGRAM_CHANNEL_ID || "",
    webhookSecret: process.env.TELEGRAM_WEBHOOK_SECRET || "",
  };
}

/** Telegram is "live" only when a token and a channel are configured; otherwise sandbox. */
export function telegramLive(): boolean {
  const t = telegramConfig();
  return Boolean(t.botToken && t.channelId);
}

/** Campus timezone. Reminders and "3 days before" are computed in calendar days here. */
export const CAMPUS_TZ = "Asia/Kolkata";

export function schedulerEnabled(): boolean {
  return process.env.CB_SCHEDULER !== "off";
}

export function schedulerIntervalMs(): number {
  const n = Number(process.env.CB_SCHEDULER_INTERVAL_MS);
  return Number.isFinite(n) && n >= 5_000 ? n : 20_000;
}
