import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bridgeDb } from "./db";
import { type BridgeActor } from "./shared";
import { changeCircular, circularHistory, listCirculars, listPublished, publishDue } from "./circulars";
import { acceptableDraft, draftCircular } from "./circulars-draft";

vi.mock("server-only", () => ({}));

const staff: BridgeActor = { id: "writer", name: "Demo Staff", role: "staff", department: "CSE" };
const hod: BridgeActor = { ...staff, id: "reviewer", name: "Demo HOD", role: "hod" };
const admin: BridgeActor = { ...staff, id: "admin", name: "Campus Admin", role: "admin", department: null };
const student: BridgeActor = { ...staff, id: "student", role: "student" };
const request = { action: "request", details: "Register by 10 May for the robotics workshop." };
const now = new Date("2026-05-01T00:00:00.000Z");
const run = (actor: BridgeActor, data: Record<string, unknown>) => changeCircular(actor, data, "en", now);
const event = (row: { id: string; version: number }, action: string) => ({ id: row.id, version: row.version, action });

beforeEach(() => { vi.stubEnv("BRIDGE_OLLAMA_MODEL", ""); vi.stubEnv("BRIDGE_DRAFT_PROVIDER", ""); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("circular workflow with a real in-memory database", () => {
  it("records versions, prevents early publication and commits one Telegram message", async () => {
    const draft = await run(staff, request);
    expect(draft.stage).toBe("pending");
    expect(draft.body).toContain("BVC Institute");
    expect(draft.body).toContain(request.details);
    expect(listPublished(student).some(c => c.id === draft.id)).toBe(false);
    await expect(run(admin, event(draft, "publish"))).rejects.toMatchObject({ status: 409 });
    const revised = await run(hod, { ...event(draft, "edit"), title: "Robotics workshop", body: draft.body });
    await expect(run(hod, event(draft, "approve"))).rejects.toMatchObject({ status: 409 });
    const approved = await run(hod, event(revised, "approve"));
    await expect(run(staff, { ...event(approved, "edit"), title: "Replacement", body: draft.body }))
      .rejects.toMatchObject({ status: 409 });
    const at = new Date(now.getTime() + 120_000);
    const scheduled = await run(admin, { ...event(approved, "schedule"), publishAt: at.toISOString() });
    expect(publishDue(now)).toBe(0);
    expect(publishDue(at)).toBe(1);
    expect(publishDue(at)).toBe(0);
    const copy = listPublished(student).find(row => row.id === draft.id);
    expect(copy).toMatchObject({ title: revised.title, body: revised.body });
    expect(copy).not.toHaveProperty("actor");
    expect(listPublished({ ...student, department: "EEE" })).toEqual([]);
    const versions = circularHistory(hod, draft.id);
    expect(versions.map(v => v.action)).toEqual(["publish", "schedule", "approve", "edit", "request"]);
    expect(versions.at(-1)?.actor).toBe(staff.id);
    expect(versions[0].updatedAt).toBe(at.toISOString());
    const db = bridgeDb();
    const messages = db.prepare("SELECT message FROM bridge_outbox WHERE key = ?").all("circular:" + draft.id);
    expect(messages.length).toBe(1);
    expect(messages[0].message).toContain(approved.body);
    expect(db.prepare("SELECT action FROM bridge_audit WHERE target=?").all(draft.id)).toHaveLength(5);
    expect(() => db.prepare("UPDATE circular_revisions SET body = 'changed' WHERE id=?").run(draft.id)).toThrow();
    await expect(run(admin, event(scheduled, "publish"))).rejects.toMatchObject({ status: 409 });
  });

  it("enforces authorship, department, role and independent approval", async () => {
    const draft = await run(staff, request);
    for (const wrong of [admin, student, hod]) {
      await expect(run(wrong, request)).rejects.toMatchObject({ status: 403 });
    }
    for (const wrong of [admin, staff, student, { ...hod, department: "ECE" }, { ...hod, id: staff.id }]) {
      await expect(run(wrong, event(draft, "approve"))).rejects.toMatchObject({ status: 403 });
    }
    await expect(run(hod, event(draft, "publish"))).rejects.toMatchObject({ status: 403 });
    await expect(run({ ...staff, id: "other" }, event(draft, "edit"))).rejects.toMatchObject({ status: 403 });
    expect(() => circularHistory(student, draft.id)).toThrow("denied");
    expect(() => listCirculars(student)).toThrow("denied");
    expect(listCirculars({ ...hod, department: "ECE" })).toEqual([]);
    expect(listCirculars({ ...staff, id: "other" })).toEqual([]);
    expect(listCirculars(hod).map(row => row.id)).toContain(draft.id);
    expect(listCirculars(admin).map(row => row.id)).toContain(draft.id);
  });

  it("returns rejected drafts to staff and invalidates old schedules", async () => {
    const draft = await run(staff, request);
    await expect(run(hod, event(draft, "reject"))).rejects.toMatchObject({ status: 400 });
    const rejected = await run(hod, { ...event(draft, "reject"), reason: "Include the venue" });
    await expect(run(admin, event(rejected, "publish"))).rejects.toMatchObject({ status: 409 });
    const revision = await run(staff, { ...event(rejected, "edit"), title: draft.title, body: draft.body + " Lab 3." });
    expect(revision.action).toBe("resubmit");
    const approved = await run(hod, event(revision, "approve"));
    for (const bad of ["not a date", now.toISOString(), "2030-05-01T01:20:00.000Z"]) {
      await expect(run(admin, { ...event(approved, "schedule"), publishAt: bad })).rejects.toMatchObject({ status: 400 });
    }
    const first = await run(admin, { ...event(approved, "schedule"), publishAt: "2026-05-01T11:00:00.000Z" });
    const second = await run(admin, { ...event(first, "schedule"), publishAt: "2026-05-01T12:00:00.000Z" });
    expect(publishDue(new Date("2026-05-01T11:20:00.000Z"))).toBe(0);
    const posted = await run(admin, event(second, "publish"));
    expect(posted.stage).toBe("published");
    expect(publishDue(new Date("2026-05-01T13:00:00.000Z"))).toBe(0);
  });

  it("rejects malformed and oversized notes", async () => {
    for (const details of ["", "short", true, "a".repeat(2001), "a successful\u0000invalid entry"]) {
      await expect(run(staff, { ...request, details })).rejects.toMatchObject({ status: 400 });
    }
    await expect(run(staff, { ...request, action: "bypass" })).rejects.toMatchObject({ status: 400 });
    await expect(run(staff, { ...request, action: "edit", version: "0" })).rejects.toMatchObject({ status: 400 });
  });

  it("uses a local model only if configured and falls back when dates change", async () => {
    const input = { ...request, title: "", lang: "te" as const, department: "CSE" };
    const mock = vi.fn();
    vi.stubGlobal("fetch", mock);
    const draft = await draftCircular(input, now);
    expect(draft.body).toContain("సర్క్యులర్");
    expect(mock).not.toHaveBeenCalled();
    vi.stubEnv("BRIDGE_OLLAMA_MODEL", "test");
    mock.mockResolvedValueOnce(Response.json({ done: true, response: "Register by 11 May for the robotics workshop." }));
    expect((await draftCircular(input, now)).method).toBe("local");
    mock.mockResolvedValueOnce(Response.json({ done: true, response: "The workshop application closes on 10 May." }));
    const revised = await draftCircular({ ...input, lang: "hi" }, now);
    expect(revised.method).toBe("ollama");
    expect(revised.body).toContain("परिपत्र");
    expect(mock.mock.calls[0][0]).toBe("http://127.0.0.1:11434/api/generate");
  });

  it("drafts with Gemini only when chosen, fails over between models and keeps every number", async () => {
    const input = { ...request, title: "", lang: "te" as const, department: "CSE" };
    const mock = vi.fn();
    vi.stubGlobal("fetch", mock);
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    expect((await draftCircular(input, now)).method).toBe("local");
    expect(mock).not.toHaveBeenCalled();

    vi.stubEnv("BRIDGE_DRAFT_PROVIDER", "gemini");
    vi.stubEnv("BRIDGE_GEMINI_MODEL", "first-model,second-model");
    const reply = (text: string) => Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
    mock.mockResolvedValueOnce(new Response("quota", { status: 429 }))
      .mockResolvedValueOnce(reply("రోబోటిక్స్ వర్క్‌షాప్ కోసం మే 10 లోగా నమోదు చేసుకోండి."));
    const draft = await draftCircular(input, now);
    expect(draft.method).toBe("gemini");
    expect(draft.ms).toBeLessThan(30_000);
    expect(draft.body).toContain("సర్క్యులర్");
    expect(draft.body).toContain("మే 10");
    expect(mock.mock.calls.map(call => String(call[0]))).toEqual([
      "https://generativelanguage.googleapis.com/v1beta/models/first-model:generateContent",
      "https://generativelanguage.googleapis.com/v1beta/models/second-model:generateContent",
    ]);
    expect(mock.mock.calls[1][1].headers["X-goog-api-key"]).toBe("test-key");
    expect(JSON.parse(mock.mock.calls[1][1].body).contents[0].parts[0].text).toContain("10 May");

    mock.mockReset();
    mock.mockImplementation(async () => reply("Register by 12 May for the robotics workshop."));
    const guarded = await draftCircular(input, now);
    expect(guarded.method).toBe("local");
    expect(guarded.body).toContain(request.details);
  });

  it("treats Telugu and Devanagari digits as the same facts and rejects markdown", () => {
    expect(acceptableDraft("Submit by 10 May", "మే ౧౦ లోగా సమర్పించండి")).toBe(true);
    expect(acceptableDraft("Submit by 10 May", "१० मई तक जमा करें")).toBe(true);
    expect(acceptableDraft("Submit by 10 May", "Submit by 11 May")).toBe(false);
    expect(acceptableDraft("Submit by 10 May", "# Notice\nSubmit by 10 May")).toBe(false);
  });

  it("records who acted by name and how long the draft took", async () => {
    const draft = await run(staff, { ...request, details: "Seminar on 14 May in Hall 2 for all third-year students." });
    const [first] = circularHistory(admin, draft.id);
    expect(first.actorName).toBe("Demo Staff · staff");
    const entry = bridgeDb().prepare("SELECT actor, detail FROM bridge_audit WHERE target=? ORDER BY id DESC").get(draft.id) as { actor: string; detail: string };
    expect(entry.actor).toBe("Demo Staff");
    expect(entry.detail).toMatch(/local draft in \d+\.\ds/);
  });
});
