import { apiRoute, jsonResponse } from "@/backend/campusbridge/api";
import { writeAudit } from "@/backend/campusbridge/audit";
import { sessionCookie, signSession, verifyPasswordOrDummy } from "@/backend/campusbridge/auth";
import { permissionsFor } from "@/shared/campusbridge/roles";
import { findUserForLogin } from "@/backend/campusbridge/users";
import { loginSchema } from "@/backend/campusbridge/validation";
import { maskEmail } from "@/backend/campusbridge/redact";
import { checkRateLimit } from "@/backend/campusbridge/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** POST /api/cb/auth/login — bcrypt check, then a signed session cookie. 5 tries/min per IP. */
export const POST = apiRoute({ access: "public", rateLimit: "login", body: loginSchema }, async ({ db, body, req, ip }) => {
  // A second limit per ACCOUNT, independent of IP: rotating or spoofing IPs cannot
  // be used to keep guessing one student's password (10 tries / 15 min).
  const perAccount = checkRateLimit(`login-account:${body.email}`, { limit: 10, windowMs: 15 * 60_000 });
  if (!perAccount.ok) {
    await writeAudit(db, { actor: null, action: "rate_limit.exceeded", outcome: "denied", details: { limiter: "login-account", email: maskEmail(body.email) }, ip });
    return jsonResponse({ error: "rate_limited", message: "Too many attempts for this account.", retryAfterSeconds: perAccount.retryAfterSeconds }, 429, { "Retry-After": String(perAccount.retryAfterSeconds) });
  }
  const found = await findUserForLogin(db, body.email);
  const ok = await verifyPasswordOrDummy(body.password, found?.passwordHash ?? null);
  if (!found || !ok) {
    await writeAudit(db, { actor: null, action: "auth.login_failed", outcome: "denied", details: { email: maskEmail(body.email) }, ip });
    // Same message for unknown email and wrong password: no account enumeration.
    return jsonResponse({ error: "invalid_credentials", message: "Email or password is incorrect." }, 401);
  }
  const token = await signSession(found.user);
  await writeAudit(db, { actor: { id: found.user.id, email: found.user.email, role: found.user.role }, action: "auth.login", ip });
  const secure = new URL(req.url).protocol === "https:";
  return jsonResponse({ user: found.user, permissions: permissionsFor(found.user.role), token }, 200, { "Set-Cookie": sessionCookie(token, secure) });
});
