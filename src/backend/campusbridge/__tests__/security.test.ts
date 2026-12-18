// R4 — roles (403), validation (400/415), rate limits (429), no crashes (500 JSON),
// protected data (hashes/phones/roll numbers never leave the server), audit log.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as login } from "@/app/api/cb/auth/login/route";
import { POST as logout } from "@/app/api/cb/auth/logout/route";
import { GET as me } from "@/app/api/cb/me/route";
import { GET as audit } from "@/app/api/cb/audit/route";
import { GET as users } from "@/app/api/cb/users/route";
import { GET as students } from "@/app/api/cb/students/route";
import { POST as requestCircular, GET as listCirculars } from "@/app/api/cb/circulars/route";
import { POST as approve } from "@/app/api/cb/circulars/[id]/approve/route";
import { GET as opportunities } from "@/app/api/cb/opportunities/route";
import { POST as feedsRun, GET as feedsHealth } from "@/app/api/cb/opportunities/feeds/route";
import { POST as ask } from "@/app/api/cb/assistant/ask/route";
import { POST as resume } from "@/app/api/cb/resume/score/route";
import { POST as tick } from "@/app/api/cb/scheduler/tick/route";
import { POST as webhook } from "@/app/api/cb/telegram/webhook/route";
import { POST as linkCode } from "@/app/api/cb/telegram/link/route";
import { GET as outbox } from "@/app/api/cb/outbox/route";
import { apiRoute } from "../api";
import { hashPassword, verifyPassword } from "../auth";
import type { Db } from "../db";
import { redact, maskEmail } from "../redact";
import { resetRateLimits, checkRateLimit } from "../rate-limit";
import { allowed, permissionsFor } from "@/shared/campusbridge/roles";
import { call, freshDb, login as loginAs } from "./helpers";

let db: Db;
const tokens: Record<string, string> = {};

beforeAll(async () => {
  db = await freshDb();
  for (const [k, email] of Object.entries({ student: "ananya.cse@example.com", staff: "staff.cse@example.com", hod: "hod.cse@example.com", admin: "admin@example.com" })) {
    tokens[k] = await loginAs(email);
  }
});
afterAll(async () => {
  await db.close();
});
beforeEach(() => resetRateLimits());

const SENSITIVE = /password|hash|phone|roll|telegram_chat|chat_id|90000/i;

describe("authentication", () => {
  it("stores bcrypt hashes, never plain passwords", async () => {
    const rows = await db.query<{ password_hash: string }>("select password_hash from cb_users limit 3");
    for (const r of rows) expect(r.password_hash).toMatch(/^\$2[aby]\$10\$/);
    const h = await hashPassword("x-secret");
    expect(await verifyPassword("x-secret", h)).toBe(true);
    expect(await verifyPassword("wrong", h)).toBe(false);
  });

  it("logs in with a signed cookie and rejects bad credentials identically", async () => {
    const ok = await call(login, { body: { email: "hod.cse@example.com", password: "CampusBridge@2026" } });
    expect(ok.status).toBe(200);
    expect(ok.headers.get("set-cookie")).toMatch(/cb_session=.*HttpOnly; SameSite=Lax/);
    expect(ok.json.user.role).toBe("hod");
    expect(JSON.stringify(ok.json.user)).not.toMatch(SENSITIVE);

    const wrongPw = await call(login, { body: { email: "hod.cse@example.com", password: "nope" } });
    const noUser = await call(login, { body: { email: "ghost@example.com", password: "nope" } });
    expect(wrongPw.status).toBe(401);
    expect(noUser.status).toBe(401);
    expect(wrongPw.json.message).toBe(noUser.json.message);
  });

  it("accepts the session cookie as well as a bearer token, and rejects tampered tokens", async () => {
    const viaCookie = await me(new Request("http://localhost/api/cb/me", { headers: { cookie: `cb_session=${tokens.staff}` } }), { params: Promise.resolve({}) });
    expect(viaCookie.status).toBe(200);
    expect((await call(me, { token: `${tokens.staff}x` })).status).toBe(401);
    expect((await call(me)).status).toBe(401);
  });

  it("logs out by clearing the cookie", async () => {
    const r = await call(logout, { token: tokens.student, body: {} });
    expect(r.status).toBe(200);
    expect(r.headers.get("set-cookie")).toContain("Max-Age=0");
  });
});

describe("role-based access (R4.1)", () => {
  it("has the four required roles with distinct permissions", () => {
    expect(allowed("hod", "circular.review")).toBe(true);
    expect(allowed("staff", "circular.review")).toBe(false);
    expect(allowed("admin", "circular.review")).toBe(false);
    expect(allowed(null, "audit.read")).toBe(false);
    expect(permissionsFor("student")).toContain("resume.score");
    expect(permissionsFor("admin")).toContain("audit.read");
  });

  it("returns 403 when a role calls an action it is not allowed", async () => {
    const fakeId = "00000000-0000-4000-8000-000000000000";
    expect((await call(approve, { token: tokens.student, body: { expectedVersion: 1 }, params: { id: fakeId } })).status).toBe(403);
    expect((await call(approve, { token: tokens.staff, body: { expectedVersion: 1 }, params: { id: fakeId } })).status).toBe(403);
    expect((await call(requestCircular, { token: tokens.student, body: {} })).status).toBe(403);
    expect((await call(listCirculars, { token: tokens.student })).status).toBe(403);
    expect((await call(audit, { token: tokens.staff })).status).toBe(403);
    expect((await call(audit, { token: tokens.hod })).status).toBe(403);
    expect((await call(users, { token: tokens.hod })).status).toBe(403);
    expect((await call(students, { token: tokens.student })).status).toBe(403);
    expect((await call(feedsRun, { token: tokens.staff, body: {} })).status).toBe(403);
    expect((await call(resume, { token: tokens.admin, body: { text: "x".repeat(100) } })).status).toBe(403);
    expect((await call(tick, { token: tokens.hod, body: {} })).status).toBe(403);
    expect((await call(outbox, { token: tokens.student })).status).toBe(403);
    expect((await call(linkCode, { token: tokens.admin, body: {} })).status).toBe(403);
  });

  it("returns 401 to signed-out callers of protected routes", async () => {
    expect((await call(audit)).status).toBe(401);
    expect((await call(opportunities)).status).toBe(401);
  });

  it("stops a student reading another student's matches but lets a mentor", async () => {
    const other = (await db.query<{ id: string }>("select id from cb_users where email = 'ravi.ece@example.com'"))[0].id;
    expect((await call(opportunities, { token: tokens.student, path: `/api/cb/opportunities?studentId=${other}` })).status).toBe(403);
    const mentor = await call(opportunities, { token: tokens.staff, path: `/api/cb/opportunities?studentId=${other}` });
    expect(mentor.status).toBe(200);
    expect(mentor.json.student.department).toBe("ECE");
  });

  it("writes denied attempts to the audit log, readable by admin only", async () => {
    const r = await call(audit, { token: tokens.admin, path: "/api/cb/audit?action=auth.denied" });
    expect(r.status).toBe(200);
    expect(r.json.entries.length).toBeGreaterThan(3);
    const e = r.json.entries[0];
    expect(e).toMatchObject({ action: "auth.denied", outcome: "denied" });
    expect(e.at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(e.actorEmail).toContain("@");
    const logins = await call(audit, { token: tokens.admin, path: "/api/cb/audit?action=auth.login" });
    expect(logins.json.entries.length).toBeGreaterThanOrEqual(4);
  });
});

describe("validation, rate limiting and error handling (R4.2)", () => {
  it("rejects invalid input with field-level 400s, non-JSON with 415, oversize with 413", async () => {
    const bad = await call(requestCircular, { token: tokens.staff, body: { category: "party", topic: "x", department: "CSE", eventDate: "22/12/2026" } });
    expect(bad.status).toBe(400);
    expect(bad.json.issues.map((i: { path: string }) => i.path)).toEqual(expect.arrayContaining(["category", "topic", "eventDate"]));
    expect((await call(requestCircular, { token: tokens.staff, body: "{oops", contentType: "application/json" })).status).toBe(400);
    expect((await call(requestCircular, { token: tokens.staff, body: "topic=x", contentType: "application/x-www-form-urlencoded" })).status).toBe(415);
    expect((await call(ask, { body: { question: "x".repeat(200_000) } })).status).toBe(413);
    expect((await call(login, { body: { email: "not-an-email", password: "" } })).status).toBe(400);
  });

  it("returns 429 with Retry-After after 5 login attempts a minute from one IP", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 7; i++) statuses.push((await call(login, { ip: "203.0.113.9", body: { email: "admin@example.com", password: "guess" } })).status);
    expect(statuses.slice(0, 5)).toEqual([401, 401, 401, 401, 401]);
    expect(statuses[5]).toBe(429);
    const r = await call(login, { ip: "203.0.113.9", body: { email: "admin@example.com", password: "CampusBridge@2026" } });
    expect(r.status).toBe(429);
    expect(Number(r.headers.get("retry-after"))).toBeGreaterThan(0);
    // Another IP is unaffected.
    expect((await call(login, { ip: "203.0.113.10", body: { email: "admin@example.com", password: "CampusBridge@2026" } })).status).toBe(200);
  });

  it("rate-limits the public assistant per IP", async () => {
    let last = 0;
    for (let i = 0; i < 21; i++) last = (await call(ask, { ip: "198.51.100.7", body: { question: "hostel fee?" } })).status;
    expect(last).toBe(429);
    expect(checkRateLimit("unit", { limit: 1, windowMs: 1000 }, 0).ok).toBe(true);
    expect(checkRateLimit("unit", { limit: 1, windowMs: 1000 }, 10).ok).toBe(false);
    expect(checkRateLimit("unit", { limit: 1, windowMs: 1000 }, 2000).ok).toBe(true);
  });

  it("turns an unexpected exception into a 500 JSON response, never a crash or a stack trace", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const boom = apiRoute({ access: "public" }, async () => {
      throw new Error("db exploded at /secret/path password=hunter2");
    });
    const r = await call(boom);
    expect(r.status).toBe(500);
    expect(r.json.error).toBe("internal_error");
    expect(JSON.stringify(r.json)).not.toMatch(/exploded|secret|hunter2|at /);
    expect(r.json.requestId).toMatch(/^[0-9a-f]{8}$/);
    spy.mockRestore();
  });
});

describe("protecting student and staff data (R4.3)", () => {
  it("never returns hashes, phone numbers, roll numbers or chat ids", async () => {
    const meRes = await call(me, { token: tokens.student });
    const usersRes = await call(users, { token: tokens.admin });
    const studentsRes = await call(students, { token: tokens.hod });
    for (const r of [meRes, usersRes, studentsRes]) {
      expect(r.status).toBe(200);
      expect(JSON.stringify(r.json)).not.toMatch(SENSITIVE);
    }
    expect(usersRes.json.users.length).toBeGreaterThanOrEqual(11);
    // ...even though the database really holds them:
    const raw = await db.query<{ phone: string }>("select phone from cb_users where email = 'ananya.cse@example.com'");
    expect(raw[0].phone).toContain("90000");
  });

  it("redacts secrets and personal fields before logging", () => {
    const out = redact({ email: "a@b.c", password: "x", nested: { phone: "1", roll_no: "2", ok: true }, list: [{ token: "t" }] });
    expect(out).toEqual({ email: "a@b.c", password: "[redacted]", nested: { phone: "[redacted]", roll_no: "[redacted]", ok: true }, list: [{ token: "[redacted]" }] });
    expect(maskEmail("vinod@example.com")).toBe("v***@example.com");
  });

  it("refuses Telegram webhook calls without the shared secret", async () => {
    process.env.TELEGRAM_WEBHOOK_SECRET = "hook-secret";
    expect((await call(webhook, { body: { message: { chat: { id: 1 }, text: "hi" } } })).status).toBe(403);
    const ok = await webhook(
      new Request("http://localhost/api/cb/telegram/webhook", {
        method: "POST",
        headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": "hook-secret" },
        body: JSON.stringify({ message: { chat: { id: 99 }, text: "MBA fee?" } }),
      }),
    );
    expect(ok.status).toBe(200);
    const sent = await db.query<{ text: string; mode: string }>("select text, mode from cb_outbox where ref_type = 'assistant' order by id desc limit 1");
    expect(sent[0].mode).toBe("sandbox");
    expect(sent[0].text).toContain("35,000");
    delete process.env.TELEGRAM_WEBHOOK_SECRET;
  });

  it("lets admins see feed health and the outbox; students can get a Telegram link code", async () => {
    expect((await call(feedsHealth, { token: tokens.admin })).json.feeds).toHaveLength(4);
    expect((await call(outbox, { token: tokens.admin })).json.telegramLive).toBe(false);
    const code = await call(linkCode, { token: tokens.student, body: {} });
    expect(code.json.code).toMatch(/^\d{6}$/);
  });
});

describe("per-account login limit", () => {
  it("blocks password guessing on one account even from rotating IPs", async () => {
    resetRateLimits();
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) statuses.push((await call(login, { body: { email: "divya.cse@example.com", password: `guess-${i}` } })).status);
    expect(statuses.slice(0, 10).every((s) => s === 401)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});
