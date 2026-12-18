// Studio API requests must pass the same campus role gate as the page.
// An optional studio PIN is an additional check on configured campuses.
import { getSessionUser } from "@/backend/auth/server";
import { isSupabaseAdminConfigured, isSupabaseConfigured } from "@/backend/supabase/client";
import { can } from "@/shared/auth/roles";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

// Without a shared secret a PIN session ends at process restart.
const ephemeralSecret = randomBytes(32);
const SESSION_COOKIE = "bvcits_admin_session";
const SESSION_TTL_MS = 12 * 3600 * 1000;

export function isDevMode(): boolean {
  return !process.env.ADMIN_PIN;
}

async function campusAccess(): Promise<boolean> {
  if (!isSupabaseConfigured()) {
    // A service key alone can still select the persistent marketing store.
    if (isSupabaseAdminConfigured()) return false;
    return process.env.NODE_ENV !== "production" || !!process.env.ADMIN_PIN;
  }
  const user = await getSessionUser();
  return !!user && can(user.role, "marketing.studio");
}

function signature(payload: string, pin: string): Buffer {
  return createHmac("sha256", process.env.ADMIN_SESSION_SECRET || ephemeralSecret)
    .update("studio-session:" + payload + ":" + pin).digest();
}

export function issueToken(pin: string): string {
  const payload = String(Date.now());
  return payload + "." + signature(payload, pin).toString("base64url");
}

export function verifyToken(token: string, pin: string): boolean {
  const parts = token.split(".");
  if (parts.length !== 2 || !/^\d{13}$/.test(parts[0]) || !/^[\w-]{43}$/.test(parts[1])) return false;
  const age = Date.now() - Number(parts[0]);
  return age >= 0 && age <= SESSION_TTL_MS &&
    timingSafeEqual(Buffer.from(parts[1], "base64url"), signature(parts[0], pin));
}

export async function login(pin: string): Promise<{ ok: boolean; dev: boolean }> {
  if (!await campusAccess()) return { ok: false, dev: false };
  if (isDevMode()) return { ok: true, dev: true };
  if (!process.env.ADMIN_PIN || pin !== process.env.ADMIN_PIN) return { ok: false, dev: false };
  const jar = await cookies();
  jar.set(SESSION_COOKIE, issueToken(pin), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_TTL_MS / 1000 });
  return { ok: true, dev: false };
}

export async function logout(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export async function requireAdmin(): Promise<{ ok: boolean; dev: boolean }> {
  if (!await campusAccess()) return { ok: false, dev: false };
  if (isDevMode()) return { ok: true, dev: true };
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token || !process.env.ADMIN_PIN || !verifyToken(token, process.env.ADMIN_PIN)) {
    return { ok: false, dev: false };
  }
  return { ok: true, dev: false };
}