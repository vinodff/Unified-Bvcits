// One wrapper for every CampusBridge API route (R4).
//
// In order, for every request:
//   1. resolve the session (role re-read from the DB)
//   2. rate limit          → 429 + Retry-After        (R4.2)
//   3. permission check    → 401 signed out / 403 wrong role (R4.1)
//   4. validate the body   → 400 with field errors    (R4.2)
//   5. run the handler
//   6. any unexpected error → 500 with a request id, no stack, no crash (R4.2)
//
// Routes declare what they need instead of re-implementing these checks, so a
// route cannot forget one.

import { randomUUID } from "node:crypto";
import type { ZodType } from "zod";
import { writeAudit } from "./audit";
import { sessionUser } from "./auth";
import { getDb, type Db } from "./db";
import { ApiError } from "./errors";
import { checkRateLimit, RATE_LIMITS, type RateLimitName } from "./rate-limit";
import { log } from "./redact";
import { allowed, type Permission } from "@/shared/campusbridge/roles";
import type { PublicUser } from "./users";

const MAX_BODY_BYTES = 100_000;

export type Access = Permission | "public" | "authenticated";

export interface ApiContext<TBody, TParams> {
  req: Request;
  db: Db;
  user: PublicUser | null;
  body: TBody;
  params: TParams;
  ip: string | null;
  requestId: string;
}

/** The signed-in user, for handlers whose access rule already guaranteed one. */
export function requireUser(ctx: { user: PublicUser | null }): PublicUser {
  if (!ctx.user) throw new ApiError(401, "unauthorized", "Sign in required.");
  return ctx.user;
}

export function clientIp(req: Request): string | null {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim() || null;
  return req.headers.get("x-real-ip") ?? null;
}

export function jsonResponse(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
}

function errorResponse(status: number, code: string, message: string, requestId: string, extra: Record<string, unknown> = {}, headers: Record<string, string> = {}) {
  return jsonResponse({ error: code, message, requestId, ...extra }, status, { "X-Request-Id": requestId, ...headers });
}

export interface RouteOptions<TBody> {
  access: Access;
  rateLimit?: RateLimitName;
  body?: ZodType<TBody>;
}

type RouteContext<TParams> = { params: Promise<TParams> };

export function apiRoute<TBody = undefined, TParams = Record<string, string>>(
  options: RouteOptions<TBody>,
  handler: (ctx: ApiContext<TBody, TParams>) => Promise<unknown>,
) {
  // routeCtx is typed as required (Next.js always passes it); tests may omit it.
  return async (req: Request, routeCtx: RouteContext<TParams>): Promise<Response> => {
    const requestId = randomUUID().slice(0, 8);
    const ip = clientIp(req);
    let db: Db | null = null;
    let user: PublicUser | null = null;

    try {
      db = await getDb();
      user = await sessionUser(db, req);

      // 2. Rate limit — keyed per user when signed in, per IP otherwise.
      if (options.rateLimit) {
        const rule = RATE_LIMITS[options.rateLimit];
        const key = `${options.rateLimit}:${user?.id ?? ip ?? "anonymous"}`;
        const result = checkRateLimit(key, rule);
        if (!result.ok) {
          await writeAudit(db, {
            actor: user ? { id: user.id, email: user.email, role: user.role } : null,
            action: "rate_limit.exceeded",
            outcome: "denied",
            details: { limiter: options.rateLimit, path: new URL(req.url).pathname },
            ip,
          });
          return errorResponse(429, "rate_limited", "Too many requests. Please wait and try again.", requestId, { retryAfterSeconds: result.retryAfterSeconds }, { "Retry-After": String(result.retryAfterSeconds) });
        }
      }

      // 3. Access control.
      if (options.access !== "public") {
        if (!user) return errorResponse(401, "unauthorized", "Sign in required.", requestId);
        if (options.access !== "authenticated" && !allowed(user.role, options.access)) {
          await writeAudit(db, {
            actor: { id: user.id, email: user.email, role: user.role },
            action: "auth.denied",
            outcome: "denied",
            details: { permission: options.access, method: req.method, path: new URL(req.url).pathname },
            ip,
          });
          return errorResponse(403, "forbidden", `The ${user.role} role cannot do this (${options.access}).`, requestId);
        }
      }

      // 4. Body validation.
      let body = undefined as TBody;
      if (options.body) {
        const length = Number(req.headers.get("content-length") ?? "0");
        if (length > MAX_BODY_BYTES) return errorResponse(413, "payload_too_large", "Request body is too large.", requestId);
        const type = req.headers.get("content-type") ?? "";
        // Requiring JSON also blocks cross-site form posts (a simple CSRF vector).
        if (!type.includes("application/json")) {
          return errorResponse(415, "unsupported_media_type", "Send the body as application/json.", requestId);
        }
        let raw: unknown;
        try {
          const text = await req.text();
          if (text.length > MAX_BODY_BYTES) return errorResponse(413, "payload_too_large", "Request body is too large.", requestId);
          raw = text ? JSON.parse(text) : {};
        } catch {
          return errorResponse(400, "invalid_json", "The request body is not valid JSON.", requestId);
        }
        const parsed = options.body.safeParse(raw);
        if (!parsed.success) {
          return errorResponse(400, "validation_failed", "Some fields are invalid.", requestId, {
            issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
          });
        }
        body = parsed.data;
      }

      const params = (routeCtx?.params ? await routeCtx.params : {}) as TParams;
      const result = await handler({ req, db, user, body, params, ip, requestId });
      if (result instanceof Response) return result;
      return jsonResponse(result, 200, { "X-Request-Id": requestId });
    } catch (err) {
      if (err instanceof ApiError) {
        return errorResponse(err.status, err.code, err.message, requestId, err.details ? { details: err.details } : {});
      }
      log.error(`unhandled error ${requestId} ${req.method} ${safePath(req)}`, {
        message: err instanceof Error ? err.message : String(err),
        userId: user?.id ?? null,
      });
      return errorResponse(500, "internal_error", "Something went wrong on our side. The error was logged.", requestId);
    }
  };
}

function safePath(req: Request): string {
  try {
    return new URL(req.url).pathname;
  } catch {
    return "?";
  }
}
