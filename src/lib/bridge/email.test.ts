import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { bridgeDb } from "./db";
import { parseCollegeRoster } from "./college";
import {
  deliverMail, mailCounts, mailStore, maskEmail, queueMail, recentMail, renderMail, requestMail, resendSend, validEmail,
  type MailRow,
} from "./email";
import { planStudentMail, syncRequestedMail, type MailStudent } from "./notify";
import { parsePreferences } from "../opportunities/preferences";
vi.mock("server-only", () => ({}));

const now = new Date("2026-04-30T06:30:00.000Z"); // 12:00 IST, 30 April
const mail = (key: string, to = "student@college.edu") => ({
  key, kind: "test" as const, to, subject: "Hello", text: "Body", html: "<p>Body</p>",
});

beforeEach(() => {
  vi.stubEnv("CAMPUS_EMAIL_MODE", "sandbox");
  vi.stubEnv("RESEND_API_KEY", "");
  vi.stubEnv("CAMPUS_EMAIL_REDIRECT", "");
  vi.stubEnv("CAMPUS_PUBLIC_URL", "http://localhost:3011");
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Unexpected network")));
  mailStore().exec("DELETE FROM bridge_mail; DELETE FROM bridge_mail_requests; DELETE FROM bridge_mail_seen;");
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("normalizes college mailboxes and rejects invalid or conflicting department lists", () => {
  const entry = { department: "CSE", email: "roll01@bvcits.edu.in", name: "Asha" };
  expect(parseCollegeRoster([entry, { department: "CSE", email: " ROLL01@bvcits.edu.in " }])).toEqual([entry]);
  expect(() => parseCollegeRoster([entry, { ...entry, department: "ECE" }])).toThrow();
  expect(() => parseCollegeRoster([{ ...entry, department: "ALL" }])).toThrow();
  expect(() => parseCollegeRoster([{ ...entry, email: "roll01@example.com" }])).toThrow();
  expect(() => parseCollegeRoster([null])).toThrow();
});

it("an admin test only processes its own email and leaves pending circulars alone", async () => {
  queueMail({ ...mail("other"), kind: "circular" }, now);
  queueMail(mail("test:admin:1"), now);
  expect(await deliverMail(now, undefined, "test:admin:1")).toBe(1);
  expect(recentMail().find(row => row.key === "other")).toMatchObject({ delivered: null, attempts: 0 });
  expect(mailCounts()).toMatchObject({ queued: 1, sandbox: 1 });
});

it("validates, masks and escapes", () => {
  expect(validEmail("a.b@college.edu")).toBe(true);
  expect(validEmail("bad address@x.com")).toBe(false);
  expect(validEmail("x@localhost")).toBe(false);
  expect(maskEmail("vinod@gmail.com")).toBe("v***@gmail.com");
  const out = renderMail({ heading: "<b>Hi</b>", intro: ["a & b"], items: [{ title: "x", url: "javascript:alert(1)" }],
    action: { label: "Go", url: "https://example.org/?a=1&b=2" }, footer: "f" });
  expect(out.html).toContain("&lt;b&gt;Hi&lt;/b&gt;");
  expect(out.html).toContain("a &amp; b");
  expect(out.html).not.toContain("javascript:");
  expect(out.html).toContain("https://example.org/?a=1&amp;b=2");
  expect(out.text).toContain("Go: https://example.org/?a=1&b=2");
});

it("queues each key once and records sandbox mail without calling Resend", async () => {
  expect(queueMail(mail("k1"), now)).toBe(true);
  expect(queueMail(mail("k1"), now)).toBe(false);
  expect(queueMail(mail("k2", "not-an-email"), now)).toBe(false);
  await expect(deliverMail(now)).resolves.toBe(1);
  await expect(deliverMail(now)).resolves.toBe(0);
  expect(fetch).not.toHaveBeenCalled();
  expect(mailCounts()).toMatchObject({ sandbox: 1, queued: 0, sent: 0 });
  expect(recentMail()[0].to).toBe("s***@college.edu");
  const logged = bridgeDb().prepare("SELECT action,target FROM bridge_audit WHERE action='email.sandbox' ORDER BY id DESC").get();
  expect(String(logged?.target)).not.toContain("student@");
});

it("sends through Resend with the idempotency key and the demo redirect", async () => {
  vi.stubEnv("CAMPUS_EMAIL_MODE", "live");
  vi.stubEnv("RESEND_API_KEY", "re_test_key_1234567890");
  vi.stubEnv("CAMPUS_EMAIL_FROM", "BVCITS <notify@callwins.live>");
  vi.stubEnv("CAMPUS_EMAIL_REDIRECT", "inbox@gmail.com");
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "email_1" }), { status: 200 }));
  vi.stubGlobal("fetch", fetcher);
  queueMail(mail("announcement:1:u1", "demo.student@example.com"), now);
  await expect(deliverMail(now)).resolves.toBe(1);
  const [url, init] = fetcher.mock.calls[0];
  expect(url).toBe("https://api.resend.com/emails");
  expect(init.headers).toMatchObject({ Authorization: "Bearer re_test_key_1234567890", "Idempotency-Key": "announcement:1:u1" });
  const body = JSON.parse(init.body);
  expect(body).toMatchObject({ from: "BVCITS <notify@callwins.live>", to: ["inbox@gmail.com"], subject: "Hello" });
  expect(body.text).toContain("addressed to d***@example.com");
  expect(mailCounts().sent).toBe(1);
});

it("fails bad requests at once, retries outages and respects the daily cap", async () => {
  vi.stubEnv("CAMPUS_EMAIL_MODE", "live");
  vi.stubEnv("RESEND_API_KEY", "re_test_key_1234567890");
  const fetcher = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ name: "validation_error" }), { status: 422 }))
    .mockResolvedValueOnce(new Response(JSON.stringify({ name: "internal_server_error" }), { status: 500 }));
  vi.stubGlobal("fetch", fetcher);
  queueMail(mail("bad"), now);
  queueMail(mail("later"), new Date(now.getTime() + 1));
  await expect(deliverMail(now)).resolves.toBe(0);
  const rows = mailStore().prepare("SELECT key,failed,next_try FROM bridge_mail ORDER BY key").all();
  expect(String(rows[0].failed)).toContain("Resend 422 validation_error");
  expect(rows[1].failed).toBeNull();
  expect(Number(rows[1].next_try)).toBeGreaterThan(now.getTime());
  const audit = bridgeDb().prepare("SELECT detail FROM bridge_audit WHERE action='email.retry' ORDER BY id DESC").get();
  expect(String(audit?.detail)).not.toContain("re_test");

  vi.stubEnv("CAMPUS_EMAIL_DAILY_LIMIT", "1");
  fetcher.mockResolvedValue(new Response(JSON.stringify({ id: "ok" }), { status: 200 }));
  const later = new Date(now.getTime() + 3_600_000);
  queueMail(mail("third"), later);
  await expect(deliverMail(later)).resolves.toBe(1);
  await expect(deliverMail(new Date(later.getTime() + 3_600_000))).resolves.toBe(0);
});

it("keeps the API key out of errors", async () => {
  vi.stubEnv("RESEND_API_KEY", "");
  await expect(resendSend({ ...mail("x"), created: "", channel: "resend", delivered: null, failed: null, attempts: 0 } as MailRow))
    .rejects.toThrow("RESEND_API_KEY is not set");
});

const listing = (id: string, deadline: string, extra: Record<string, unknown> = {}) => ({
  id, title: "Frontend Intern " + id, organization: "Acme", kind: "internship", deadline,
  apply_url: "https://jobs.lever.co/acme/" + id, status: "verified",
  skills: ["JavaScript", "React", "CSS"], description: "Build React user interfaces with JavaScript and CSS.",
  ...extra,
});
const student: MailStudent = {
  id: "s1", email: "demo.student@example.com", name: "Demo Student", department: "CSE", studyYear: 3,
  preferences: parsePreferences({ skills: ["JavaScript", "React", "CSS", "HTML"], interests: ["Web development"],
    preferredKinds: ["internship"] }),
  resumeSkills: [], saves: new Map(),
};

it("plans one daily digest of new strong matches and staged deadline reminders", () => {
  const rows = [listing("a", "2026-05-03"), listing("b", "2026-05-01"), listing("c", "2026-06-30")];
  const queued = new Set<string>();
  const state = { seen: () => false, queued: (key: string) => queued.has(key) };
  const plan = planStudentMail(student, rows, now, state);
  const digest = plan.mails.find(m => m.kind === "match");
  expect(digest?.key).toBe("matches:s1:2026-04-30");
  expect(plan.seen.sort()).toEqual(["a", "b", "c"]);
  const reminders = plan.mails.filter(m => m.kind === "deadline").map(m => m.key).sort();
  expect(reminders).toEqual(["deadline:s1:a:2026-05-03:3d", "deadline:s1:b:2026-05-01:1d"]);
  expect(plan.mails.find(m => m.key.endsWith(":1d"))?.subject).toContain("closes tomorrow");

  for (const m of plan.mails) queued.add(m.key);
  const again = planStudentMail(student, rows, now, { seen: () => true, queued: key => queued.has(key) });
  expect(again.mails).toEqual([]);
  // Two days later the 3-day listing is due tomorrow and gets its last reminder.
  const later = planStudentMail(student, rows, new Date("2026-05-02T06:30:00.000Z"), { seen: () => true, queued: key => queued.has(key) });
  expect(later.mails.map(m => m.key)).toEqual(["deadline:s1:a:2026-05-03:1d"]);
});

it("reminds about saved listings but not ones already applied to", () => {
  const weak = { skills: ["Welding"], description: "Mechanical welding shop floor.", kind: "job", title: "Welder" };
  const rows = [listing("saved", "2026-05-02", weak), listing("applied", "2026-05-02")];
  const plan = planStudentMail({ ...student, saves: new Map([["saved", "saved"], ["applied", "applied"]]) }, rows, now,
    { seen: () => true, queued: () => false });
  expect(plan.mails.map(m => m.key)).toEqual(["deadline:s1:saved:2026-05-02:3d"]);
  expect(plan.mails[0].text).toContain("You saved this listing.");
});

function fakeClient(announcement: Record<string, unknown> | null, people: Record<string, unknown>[], users: Record<string, unknown>[]) {
  const query: Record<string, unknown> = {};
  for (const name of ["select", "eq", "in", "limit"]) query[name] = vi.fn(() => query);
  query.maybeSingle = vi.fn(async () => ({ data: announcement, error: null }));
  query.then = (resolve: (value: unknown) => void) => resolve({ data: people, error: null });
  return {
    from: vi.fn(() => query),
    auth: { admin: { listUsers: vi.fn(async () => ({ data: { users }, error: null })) } },
  } as unknown as SupabaseClient;
}

it("emails a published announcement once to its audience, skipping opted-out accounts", async () => {
  const announcement = { id: "n1", title: "Placement drive", body: "TCS on 5 May", audience: ["student"], department: "CSE",
    published: true, publish_at: "2026-04-30T00:00:00Z", expires_at: null };
  const people = [{ id: "u1", email: "one@college.edu", full_name: "One" }, { id: "u2", email: "two@college.edu", full_name: "Two" }];
  const users = [{ id: "u1", user_metadata: {} }, { id: "u2", user_metadata: { email_alerts: false } }];
  requestMail("announcement", "n1", "admin", now);
  await expect(syncRequestedMail(fakeClient(announcement, people, users), now)).resolves.toBe(1);
  await expect(syncRequestedMail(fakeClient(announcement, people, users), now)).resolves.toBe(0);
  const rows = mailStore().prepare("SELECT key,subject,to_email FROM bridge_mail").all();
  expect(rows).toEqual([{ key: "announcement:n1:u1", subject: "BVCITS: Placement drive", to_email: "one@college.edu" }]);
});

it("waits for a scheduled announcement to go live", async () => {
  const scheduled = { id: "n2", title: "Later", body: "Soon", audience: [], department: null,
    published: true, publish_at: "2026-05-01T00:00:00Z", expires_at: null };
  requestMail("announcement", "n2", "admin", now);
  const client = fakeClient(scheduled, [{ id: "u1", email: "one@college.edu", full_name: "One" }], [{ id: "u1", user_metadata: {} }]);
  await expect(syncRequestedMail(client, now)).resolves.toBe(0);
  expect(mailStore().prepare("SELECT done FROM bridge_mail_requests WHERE source_id='n2'").get()?.done).toBeNull();
  await expect(syncRequestedMail(client, new Date("2026-05-01T01:00:00Z"))).resolves.toBe(1);
});
