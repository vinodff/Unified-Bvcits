// Authentication (R4.1, R4.3): bcrypt password hashes + a signed JWT in an
// HttpOnly cookie (or an Authorization: Bearer header for scripts and tests).
//
// The token only proves WHO you are. Your role is re-read from the database on
// every request, so a demoted user loses access immediately instead of when
// their token happens to expire.

import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { jwtSecret, SESSION_COOKIE, SESSION_TTL_SECONDS } from "./config";
import type { Db } from "./db";
import { getUserById, type PublicUser } from "./users";

const BCRYPT_COST = 10;

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_COST);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/**
 * A real bcrypt hash of a random string. When a login names an unknown email we
 * still compare against this, so "no such user" and "wrong password" take the
 * same time and an attacker cannot enumerate accounts by timing.
 */
const DUMMY_HASH = "$2b$10$nl5XT2T4v9NFH4VugKvdeOz00wf85MvkZmNY7gugWQAPIqVvO6xGO";

export async function verifyPasswordOrDummy(plain: string, hash: string | null): Promise<boolean> {
  const ok = await bcrypt.compare(plain, hash ?? DUMMY_HASH);
  return hash ? ok : false;
}

export async function signSession(user: PublicUser): Promise<string> {
  return new SignJWT({ role: user.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .setIssuer("campusbridge")
    .sign(jwtSecret());
}

async function userIdFromToken(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, jwtSecret(), { issuer: "campusbridge", algorithms: ["HS256"] });
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

export function readCookie(req: Request, name: string): string | null {
  const header = req.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

export function tokenFromRequest(req: Request): string | null {
  const auth = req.headers.get("authorization");
  if (auth?.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
  return readCookie(req, SESSION_COOKIE);
}

/** The signed-in user for this request, or null. Role comes from the DB, not the token. */
export async function sessionUser(db: Db, req: Request): Promise<PublicUser | null> {
  const token = tokenFromRequest(req);
  if (!token) return null;
  const id = await userIdFromToken(token);
  return id ? getUserById(db, id) : null;
}

/** Same lookup for server components, which have a cookie value rather than a Request. */
export async function sessionUserFromToken(db: Db, token: string | undefined | null): Promise<PublicUser | null> {
  if (!token) return null;
  const id = await userIdFromToken(token);
  return id ? getUserById(db, id) : null;
}

export function sessionCookie(token: string, secure: boolean): string {
  return [
    `${SESSION_COOKIE}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${SESSION_TTL_SECONDS}`,
    secure ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ");
}

export function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}
