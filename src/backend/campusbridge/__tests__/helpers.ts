// Test helpers: an in-memory PostgreSQL (PGlite) per test file, and tiny request builders
// that call the real Next.js route handlers in-process.

import { createDb, setDb, type Db } from "../db";
import { resetRateLimits } from "../rate-limit";
import { DEMO_PASSWORD_DEFAULT } from "../seed";

process.env.CB_JWT_SECRET = process.env.CB_JWT_SECRET || "test-secret-test-secret-test-secret-0123456789";
process.env.CB_QUIET = "1";
delete process.env.GEMINI_API_KEY;
delete process.env.GROQ_API_KEY;
delete process.env.TELEGRAM_BOT_TOKEN;
delete process.env.DATABASE_URL;

export const PASSWORD = DEMO_PASSWORD_DEFAULT;

/**
 * In-memory PGlite by default. Set CB_TEST_DATABASE_URL to run the same suite
 * against a real PostgreSQL server (it wipes the cb_ tables first), e.g.:
 *   CB_TEST_DATABASE_URL=postgres://u:p@localhost:5432/cbtest npx vitest run src/backend/campusbridge --no-file-parallelism
 */
export async function freshDb(): Promise<Db> {
  const url = process.env.CB_TEST_DATABASE_URL;
  if (url) {
    const wipe = await createDb({ url, seed: false });
    await wipe.exec("drop schema public cascade; create schema public;");
    await wipe.close();
    const db = await createDb({ url, seed: true });
    setDb(db);
    resetRateLimits();
    return db;
  }
  const db = await createDb({ dataDir: "memory://", seed: true });
  setDb(db);
  resetRateLimits();
  return db;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Handler = (req: Request, ctx?: any) => Promise<Response>;

let ipCounter = 0;
/** A fresh fake client IP per call unless one is given — keeps per-IP limits out of unrelated tests. */
export function nextIp(): string {
  ipCounter++;
  return `10.0.${Math.floor(ipCounter / 250)}.${ipCounter % 250}`;
}

export async function call(
  handler: Handler,
  opts: { method?: string; path?: string; token?: string; body?: unknown; params?: Record<string, string>; ip?: string; contentType?: string } = {},
): Promise<{ status: number; json: any; headers: Headers }> {
  const headers: Record<string, string> = { "x-forwarded-for": opts.ip ?? nextIp() };
  if (opts.token) headers.authorization = `Bearer ${opts.token}`;
  if (opts.body !== undefined) headers["content-type"] = opts.contentType ?? "application/json";
  const req = new Request(`http://localhost${opts.path ?? "/api/cb/test"}`, {
    method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
    headers,
    body: opts.body === undefined ? undefined : typeof opts.body === "string" ? opts.body : JSON.stringify(opts.body),
  });
  const res = await handler(req, opts.params ? { params: Promise.resolve(opts.params) } : undefined);
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, json, headers: res.headers };
}

export async function login(email: string, password = PASSWORD): Promise<string> {
  const { POST } = await import("@/app/api/cb/auth/login/route");
  const r = await call(POST as Handler, { body: { email, password } });
  if (r.status !== 200) throw new Error(`login failed for ${email}: ${r.status} ${JSON.stringify(r.json)}`);
  return r.json.token as string;
}
