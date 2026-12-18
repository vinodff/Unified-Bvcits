// Keeps sensitive student/staff fields out of logs and API responses (R4.3).

const SENSITIVE_KEYS = new Set([
  "password",
  "password_hash",
  "passwordhash",
  "token",
  "authorization",
  "cookie",
  "phone",
  "roll_no",
  "rollno",
  "telegram_chat_id",
  "telegramchatid",
  "secret",
  "api_key",
  "apikey",
]);

/** Deep-copies a value with every sensitive key replaced by "[redacted]". */
export function redact<T>(value: T, depth = 0): T {
  if (depth > 6 || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1)) as unknown as T;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = SENSITIVE_KEYS.has(k.toLowerCase()) ? "[redacted]" : redact(v, depth + 1);
  }
  return out as T;
}

/** Masks an email for logs: v***@example.com */
export function maskEmail(email: string | null | undefined): string {
  if (!email) return "";
  const [user, domain] = email.split("@");
  if (!domain) return "***";
  return `${user.slice(0, 1)}***@${domain}`;
}

/** The only logger CampusBridge code uses — it redacts before printing. */
export const log = {
  info(message: string, meta?: unknown) {
    if (process.env.CB_QUIET === "1") return;
    console.log(`[campusbridge] ${message}`, meta === undefined ? "" : JSON.stringify(redact(meta)));
  },
  warn(message: string, meta?: unknown) {
    console.warn(`[campusbridge] ${message}`, meta === undefined ? "" : JSON.stringify(redact(meta)));
  },
  error(message: string, meta?: unknown) {
    console.error(`[campusbridge] ${message}`, meta === undefined ? "" : JSON.stringify(redact(meta)));
  },
};
