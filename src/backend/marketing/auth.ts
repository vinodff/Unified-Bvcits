// Configured portals require an active Marketing Studio account. ADMIN_PIN
// can require a second, separate Studio session.

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { createClient, getSessionUser } from "@/backend/auth/server";
import { can } from "@/shared/auth/roles";
import { isSupabaseAdminConfigured, isSupabaseConfigured } from "@/backend/supabase/client";

// Without a shared secret a PIN session ends at process restart.
const SESSION_COOKIE = "bvcits_admin_session";
const SESSION_TTL_MS = 12 * 3600 * 1000;

export function isDevMode(): boolean {
  return process.env.NODE_ENV === "development" && !isSupabaseConfigured() && !process.env.ADMIN_PIN;
}

async function studioScope(): Promise<string | null> {
  if (!isSupabaseConfigured()) {
    if (isSupabaseAdminConfigured()) return null;
    return isDevMode() || process.env.ADMIN_PIN ? "standalone" : null;
  }
  const user = await getSessionUser();
  if (!user || !can(user.role, "marketing.studio")) return null;
  if (!process.env.ADMIN_PIN) return user.id;
  // A second administrator signing in on the same computer needs a fresh PIN,
  // even if clearing the previous Studio cookie failed during sign-out.
  const client = await createClient();
  const { data } = await client.auth.getClaims();
  const claims = data?.claims;
  return claims?.sub === user.id && typeof claims.session_id === "string" && claims.session_id
    ? JSON.stringify([user.id, claims.session_id]) : null;
}

function sessionSignature(issuedAt: string, pin: string, scope: string): Buffer {
  // Without a configured key, keep one unpredictable key for this server's
  // lifetime. Multiple instances must share ADMIN_SESSION_SECRET.
  const server = globalThis as typeof globalThis & { bvcitsStudioKey?: Buffer };
  const key = process.env.ADMIN_SESSION_SECRET || (server.bvcitsStudioKey ??= randomBytes(32));
  return createHmac("sha256", key).update(JSON.stringify([issuedAt, pin, scope])).digest();
}

export function issueToken(pin: string, scope: string): string {
  const issuedAt = String(Date.now());
  return `${issuedAt}.${sessionSignature(issuedAt, pin, scope).toString("hex")}`;
}

export function verifyToken(token: string, pin: string, scope: string): boolean {
  const match = /^(\d{13})\.([a-f0-9]{64})$/.exec(token);
  if (!match) return false;
  const [, issuedAt, signature] = match;
  const age = Date.now() - Number(issuedAt);
  return age >= 0 && age < SESSION_TTL_MS &&
    timingSafeEqual(Buffer.from(signature, "hex"), sessionSignature(issuedAt, pin, scope));
}

export async function login(pin: string): Promise<{ ok: boolean; dev: boolean }> {
  const scope = await studioScope();
  if (!scope) return { ok: false, dev: false };
  if (!process.env.ADMIN_PIN) return { ok: true, dev: isDevMode() };
  if (pin !== process.env.ADMIN_PIN) return { ok: false, dev: false };
  const jar = await cookies();
  jar.set(SESSION_COOKIE, issueToken(pin, scope), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_TTL_MS / 1000 });
  return { ok: true, dev: false };
}

export async function logout(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export async function requireAdmin(): Promise<{ ok: boolean; dev: boolean }> {
  const scope = await studioScope();
  if (!scope) return { ok: false, dev: false };
  if (!process.env.ADMIN_PIN) return { ok: true, dev: isDevMode() };
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token || !verifyToken(token, process.env.ADMIN_PIN, scope)) {
    return { ok: false, dev: false };
  }
  return { ok: true, dev: false };
}
