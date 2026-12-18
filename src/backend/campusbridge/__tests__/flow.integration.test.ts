// End-to-end walk through the main CampusBridge flows, through the real API route
// handlers and a real (in-memory) PostgreSQL:
//   R1  staff requests → AI drafts (college format) → wrong HOD is refused → HOD edits →
//       HOD approves for a future time → scheduler waits → publishes to portal + Telegram →
//       full history with user + time for every step
//   R3  the published circular immediately becomes assistant knowledge, with a citation
//   R2  ranked matches for two students; 3-day deadline reminder sent exactly once

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as requestCircular, GET as listCirculars } from "@/app/api/cb/circulars/route";
import { GET as getCircular, PATCH as editCircular } from "@/app/api/cb/circulars/[id]/route";
import { POST as approve } from "@/app/api/cb/circulars/[id]/approve/route";
import { POST as reject } from "@/app/api/cb/circulars/[id]/reject/route";
import { POST as revise } from "@/app/api/cb/circulars/[id]/revise/route";
import { POST as submit } from "@/app/api/cb/circulars/[id]/submit/route";
import { POST as publishNow } from "@/app/api/cb/circulars/[id]/publish/route";
import { GET as history } from "@/app/api/cb/circulars/[id]/history/route";
import { GET as publicList } from "@/app/api/cb/circulars/public/route";
import { POST as ask } from "@/app/api/cb/assistant/ask/route";
import { GET as matches } from "@/app/api/cb/opportunities/route";
import { POST as save } from "@/app/api/cb/opportunities/[id]/save/route";
import { GET as notifications } from "@/app/api/cb/notifications/route";
import { POST as resume } from "@/app/api/cb/resume/score/route";
import { POST as tickRoute } from "@/app/api/cb/scheduler/tick/route";
import type { Db } from "../db";
import { runSchedulerTick } from "../scheduler";
import { addDaysIso, todayIst } from "../time";
import { call, freshDb, login } from "./helpers";

let db: Db;
const t: Record<string, string> = {};

beforeAll(async () => {
  db = await freshDb();
  t.staff = await login("staff.cse@example.com");
  t.hod = await login("hod.cse@example.com");
  t.hodEce = await login("hod.ece@example.com");
  t.student = await login("ananya.cse@example.com");
  t.student2 = await login("ravi.ece@example.com");
  t.admin = await login("admin@example.com");
});
afterAll(async () => {
  await db.close();
});

describe("R1 — approval-driven circular workflow", () => {
  let id = "";
  let version = 1;

  it("staff requests a circular and gets an AI/template draft in the college format within 30 s", async () => {
    const started = Date.now();
    const r = await call(requestCircular, {
      token: t.staff,
      body: { category: "event", topic: "Guest Lecture on Generative AI", details: "Speaker from industry. Students must carry ID cards.", eventDate: "2026-12-22", eventTime: "10:30", venue: "Seminar Hall A", audience: "students", department: "CSE" },
    });
    expect(r.status).toBe(200);
    expect(Date.now() - started).toBeLessThan(30_000);
    const c = r.json.circular;
    id = c.id;
    version = c.version;
    expect(c.status).toBe("PENDING_APPROVAL");
    expect(c.draftMs).toBeLessThan(30_000);
    expect(c.formatted.letterhead.name).toContain("BVC INSTITUTE");
    expect(c.formatted.heading).toBe("CIRCULAR");
    expect(c.formatted.signatory).toBe("Head of the Department, CSE");
    expect(c.body).toContain("22-12-2026");
    expect(c.refNo).toBeNull();
  });

  it("is invisible to students and the public while pending", async () => {
    expect((await call(getCircular, { token: t.student, params: { id } })).status).toBe(404);
    expect((await call(getCircular, { params: { id } })).status).toBe(404);
    expect((await call(publicList)).json.circulars).toHaveLength(0);
  });

  it("cannot be published before approval", async () => {
    const r = await call(publishNow, { token: t.hod, body: {}, params: { id } });
    expect(r.status).toBe(409);
    await runSchedulerTick(db, new Date(Date.now() + 86_400_000));
    expect((await call(publicList)).json.circulars).toHaveLength(0);
  });

  it("refuses the wrong HOD (403) and lets the department HOD see it in the review queue", async () => {
    expect((await call(approve, { token: t.hodEce, body: { expectedVersion: version }, params: { id } })).status).toBe(404); // not even visible
    const queue = await call(listCirculars, { token: t.hod, path: "/api/cb/circulars?queue=review" });
    expect(queue.json.circulars.map((c: { id: string }) => c.id)).toContain(id);
  });

  it("HOD edits it — the change is versioned with before/after", async () => {
    const r = await call(editCircular, { method: "PATCH", token: t.hod, params: { id }, body: { subject: "Guest Lecture on Generative AI – Reg. (Revised)", expectedVersion: version } });
    expect(r.status).toBe(200);
    expect(r.json.circular.version).toBe(version + 1);
    // A stale editor is told about the conflict instead of overwriting.
    const stale = await call(editCircular, { method: "PATCH", token: t.hod, params: { id }, body: { subject: "Stale edit", expectedVersion: version } });
    expect(stale.status).toBe(409);
    version += 1;
  });

  it("HOD approves for a scheduled time; scheduler publishes only when that time comes", async () => {
    const publishAt = new Date(Date.now() + 60 * 60_000).toISOString();
    const r = await call(approve, { token: t.hod, params: { id }, body: { expectedVersion: version, publishAt } });
    expect(r.status).toBe(200);
    expect(r.json.circular.status).toBe("APPROVED");
    expect(r.json.circular.refNo).toMatch(/^BVCITS\/CSE\/CIR\/\d{4}\/001$/);

    const early = await runSchedulerTick(db, new Date());
    expect(early.published).toEqual([]);

    const later = await runSchedulerTick(db, new Date(Date.now() + 61 * 60_000));
    expect(later.published).toEqual([id]);
    // Idempotent: a second tick does not publish again.
    expect((await runSchedulerTick(db, new Date(Date.now() + 62 * 60_000))).published).toEqual([]);

    const pub = await call(publicList);
    expect(pub.json.circulars).toHaveLength(1);
    expect(pub.json.circulars[0].channelResults.portal.ok).toBe(true);
    expect(pub.json.circulars[0].channelResults.telegram).toMatchObject({ ok: true, mode: "sandbox" });
    const tg = await db.query<{ text: string }>("select text from cb_outbox where ref_type = 'circular' and ref_id = $1", [id]);
    expect(tg[0].text).toContain("BVCITS Circular");
    expect(tg[0].text).toContain("BVCITS/CSE/CIR/");
  });

  it("records every step with user and time", async () => {
    const r = await call(history, { token: t.staff, params: { id } });
    expect(r.status).toBe(200);
    const actions = r.json.events.map((e: { action: string }) => e.action);
    expect(actions).toEqual(["REQUESTED", "AI_DRAFTED", "SUBMITTED", "EDITED", "APPROVED", "PUBLISHING", "PUBLISHED"]);
    for (const e of r.json.events) {
      expect(e.actorName).toBeTruthy();
      expect(e.at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    }
    const edit = r.json.events.find((e: { action: string }) => e.action === "EDITED");
    expect(edit.actorName).toBe("HOD – CSE (demo)");
    expect(edit.changes.subject.after).toContain("(Revised)");
    expect((await call(history, { token: t.student, params: { id } })).status).toBe(403);
  });

  it("supports reject → revise → resubmit, and publish-now for approved circulars", async () => {
    const created = await call(requestCircular, { token: t.staff, body: { category: "holiday", topic: "Sankranti", details: "", eventDate: "2027-01-14", audience: "all", department: "CSE" } });
    const cid = created.json.circular.id;
    const rejected = await call(reject, { token: t.hod, params: { id: cid }, body: { expectedVersion: 1, reason: "Mention the reopening date." } });
    expect(rejected.json.circular.status).toBe("REJECTED");
    expect((await call(revise, { token: t.hod, params: { id: cid }, body: {} })).status).toBe(403);
    expect((await call(revise, { token: t.staff, params: { id: cid }, body: {} })).json.circular.status).toBe("DRAFT");
    const edited = await call(editCircular, { method: "PATCH", token: t.staff, params: { id: cid }, body: { body: "This is to inform all students and staff that the college will remain closed on 14-01-2027 on account of Sankranti. Classes resume on 17-01-2027.", expectedVersion: 1 } });
    expect(edited.status).toBe(200);
    expect((await call(submit, { token: t.staff, params: { id: cid }, body: {} })).json.circular.status).toBe("PENDING_APPROVAL");
    const approved = await call(approve, { token: t.hod, params: { id: cid }, body: { expectedVersion: 2, publishAt: new Date(Date.now() + 86_400_000).toISOString() } });
    expect(approved.json.circular.refNo).toMatch(/002$/);
    const now = await call(publishNow, { token: t.hod, params: { id: cid }, body: {} });
    expect(now.status).toBe(200);
    expect(now.json.circular.status).toBe("PUBLISHED");
  });

  it("R3: the published circular becomes assistant knowledge, cited", async () => {
    const r = await call(ask, { body: { question: "When is the guest lecture on Generative AI?" } });
    expect(r.status).toBe(200);
    expect(r.json.answer.answer).toContain("22-12-2026");
    expect(r.json.answer.citations[0].title).toMatch(/^Circular BVCITS\/CSE\/CIR\//);
    expect(r.json.answer.latencyMs).toBeLessThan(5_000);
  });
});

describe("R2 — matching, reminders, resume", () => {
  it("returns a ranked, explained list for two different students", async () => {
    const a = await call(matches, { token: t.student });
    const b = await call(matches, { token: t.student2 });
    expect(a.status).toBe(200);
    expect(a.json.matches.length).toBeGreaterThan(3);
    const scores = a.json.matches.map((m: { score: number }) => m.score);
    expect(scores).toEqual([...scores].sort((x, y) => y - x));
    expect(a.json.matches[0].reasons.length).toBeGreaterThan(0);
    expect(a.json.matches[0].opportunity.id).not.toBe(b.json.matches[0].opportunity.id);
    for (const m of b.json.matches) {
      const o = m.opportunity;
      expect(o.branches.length === 0 || o.branches.includes("ECE")).toBe(true);
    }
  });

  it("sends a deadline reminder exactly 3 days before, once", async () => {
    const today = todayIst();
    const target = addDaysIso(today, 3);
    const o = await db.query<{ id: string }>("select id from cb_opportunities where source = 'curated' and external_id = 'sih'");
    await db.query("update cb_opportunities set deadline = $2::date where id = $1", [o[0].id, target]);
    expect((await call(save, { token: t.student, params: { id: o[0].id }, body: { saved: true } })).status).toBe(200);
    expect((await call(save, { token: t.staff, params: { id: o[0].id }, body: { saved: true } })).status).toBe(403);

    const first = await call(tickRoute, { token: t.admin, body: {} });
    expect(first.status).toBe(200);
    expect(first.json.result.reminders).toBeGreaterThanOrEqual(1);
    const second = await runSchedulerTick(db);
    const sihReminders = await db.query<{ n: number }>("select count(*)::int as n from cb_reminders where opportunity_id = $1 and user_id = (select id from cb_users where email = 'ananya.cse@example.com')", [o[0].id]);
    expect(sihReminders[0].n).toBe(1);
    expect(second.reminders).toBe(0);

    const n = await call(notifications, { token: t.student });
    expect(n.json.notifications.some((x: { title: string }) => x.title.startsWith("⏰ 3 days left"))).toBe(true);
  });

  it("scores a resume out of 100 with three improvements", async () => {
    const text = "Ananya K\nananya@example.com\n\nEDUCATION\nBVCITS B.Tech CSE 2023-2027\n\nPROJECTS\nCampus Website — React\n- Worked on the website\n- Helped with the login page\n\nSKILLS\nReact, HTML";
    const r = await call(resume, { token: t.student, body: { text, role: "web" } });
    expect(r.status).toBe(200);
    expect(r.json.feedback.score).toBeGreaterThanOrEqual(0);
    expect(r.json.feedback.score).toBeLessThanOrEqual(100);
    expect(r.json.feedback.improvements).toHaveLength(3);
  });
});
