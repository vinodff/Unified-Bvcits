import { afterEach, describe, expect, it, vi } from "vitest";
import { draftCircular, templateDraft, validateModelDraft, type DraftRequest } from "../circulars/drafter";
import { circularToTelegram, circularToText, formatCircular, formatDateIN, formatTime12, refNumber } from "@/shared/campusbridge/circulars/format";
import { availableActions, decide, nextStatus } from "@/shared/campusbridge/circulars/state";

const req: DraftRequest = {
  category: "event",
  topic: "Guest Lecture on Generative AI",
  details: "Speaker from industry. Bring your laptops.",
  eventDate: "2026-12-22",
  eventTime: "10:30",
  venue: "Seminar Hall A",
  audience: "students",
  department: "CSE",
};

describe("circular state machine", () => {
  const staff = { id: "staff-1", role: "staff" as const, department: "CSE" };
  const hodCse = { id: "hod-1", role: "hod" as const, department: "CSE" };
  const hodEce = { id: "hod-2", role: "hod" as const, department: "ECE" };
  const pending = { status: "PENDING_APPROVAL" as const, requestedBy: "staff-1", department: "CSE" };

  it("has no road to PUBLISHED except through APPROVED", () => {
    expect(nextStatus("DRAFT", "publish")).toBeNull();
    expect(nextStatus("PENDING_APPROVAL", "claim_publish")).toBeNull();
    expect(nextStatus("APPROVED", "claim_publish")).toBe("PUBLISHING");
    expect(nextStatus("PUBLISHING", "publish")).toBe("PUBLISHED");
    expect(availableActions("PUBLISHED")).toEqual([]);
  });

  it("lets only the department HOD approve, and never the requester", () => {
    expect(decide("approve", pending, hodCse)).toEqual({ ok: true, to: "APPROVED" });
    expect(decide("approve", pending, hodEce)).toMatchObject({ ok: false, status: 403 });
    expect(decide("approve", pending, staff)).toMatchObject({ ok: false, status: 403 });
    expect(decide("approve", { ...pending, requestedBy: "hod-1" }, hodCse)).toMatchObject({ ok: false, status: 403 });
    expect(decide("approve", { ...pending, department: "ALL" }, hodEce)).toEqual({ ok: true, to: "APPROVED" });
  });

  it("voids approval when an approved circular is edited", () => {
    expect(decide("edit", { ...pending, status: "APPROVED" }, hodCse)).toEqual({ ok: true, to: "PENDING_APPROVAL" });
  });

  it("returns 409 for actions that are invalid in the current state", () => {
    expect(decide("approve", { ...pending, status: "DRAFT" }, hodCse)).toMatchObject({ ok: false, status: 409 });
    expect(decide("reject", { ...pending, status: "PUBLISHED" }, hodCse)).toMatchObject({ ok: false, status: 409 });
  });

  it("reserves publishing for the scheduler", () => {
    expect(decide("claim_publish", { ...pending, status: "APPROVED" }, hodCse)).toMatchObject({ ok: false, status: 403 });
    expect(decide("claim_publish", { ...pending, status: "APPROVED" }, "system")).toEqual({ ok: true, to: "PUBLISHING" });
    expect(decide("edit", pending, "system")).toMatchObject({ ok: false, status: 403 });
  });

  it("lets the requester submit and revise but not others", () => {
    expect(decide("submit", { ...pending, status: "DRAFT" }, staff)).toEqual({ ok: true, to: "PENDING_APPROVAL" });
    expect(decide("submit", { ...pending, status: "DRAFT" }, hodCse)).toMatchObject({ ok: false, status: 403 });
    expect(decide("revise", { ...pending, status: "REJECTED" }, staff)).toEqual({ ok: true, to: "DRAFT" });
    expect(decide("edit", { ...pending, status: "DRAFT" }, hodCse)).toMatchObject({ ok: false, status: 403 });
  });
});

describe("college format", () => {
  it("formats Indian dates and 12-hour times", () => {
    expect(formatDateIN("2026-12-22")).toBe("22-12-2026");
    expect(formatTime12("14:05")).toBe("2:05 PM");
    expect(formatTime12("00:30")).toBe("12:30 AM");
    expect(refNumber("CSE", 2026, 7)).toBe("BVCITS/CSE/CIR/2026/007");
  });

  it("adds letterhead, signatory and distribution deterministically", () => {
    const f = formatCircular({ refNo: null, date: "2026-12-19T05:00:00Z", subject: "Test – Reg.", body: "Para one.\n\nPara two.", department: "CSE", audience: "students" });
    expect(f.letterhead.name).toContain("BVC INSTITUTE");
    expect(f.refNo).toBe("(assigned on approval)");
    expect(f.paragraphs).toEqual(["Para one.", "Para two."]);
    expect(f.signatory).toBe("Head of the Department, CSE");
    expect(circularToText(f)).toContain("CIRCULAR");
    const all = formatCircular({ refNo: "R/1", date: null, subject: "S", body: "B", department: "ALL", audience: "all" });
    expect(all.signatory).toBe("Principal");
  });

  it("escapes HTML and stays under Telegram's limit", () => {
    const f = formatCircular({ refNo: "R/1", date: "2026-12-19", subject: "<b>x</b> & y", body: "z".repeat(5000), department: "CSE", audience: "students" });
    const msg = circularToTelegram(f, "https://example.org/c/1");
    expect(msg).toContain("&lt;b&gt;x&lt;/b&gt; &amp; y");
    expect(msg.length).toBeLessThan(4096);
  });
});

describe("circular drafter", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.GEMINI_API_KEY;
  });

  it("template draft contains every fact the staff member gave", () => {
    const d = templateDraft(req);
    const text = `${d.subject}\n${d.body}`;
    expect(text).toContain("22-12-2026");
    expect(text).toContain("10:30 AM");
    expect(text).toContain("Seminar Hall A");
    expect(text).toContain("Bring your laptops.");
    expect(d.subject.endsWith("– Reg.")).toBe(true);
    for (const category of ["exam", "holiday", "meeting", "fee", "general"] as const) {
      expect(templateDraft({ ...req, category }).body.length).toBeGreaterThan(40);
    }
  });

  it("rejects model drafts that drop facts, use placeholders or invent numbers", () => {
    const good = templateDraft(req);
    expect(validateModelDraft(req, good)).toEqual([]);
    expect(validateModelDraft(req, { ...good, body: good.body.replace("22-12-2026", "next week") })).toContain("date missing");
    expect(validateModelDraft(req, { ...good, body: `${good.body} Contact [Name].` })).toContain("placeholder");
    expect(validateModelDraft(req, { ...good, body: `${good.body} Call 98765 43210.` })).toContain("invented number");
    expect(validateModelDraft(req, { subject: 1, body: null })).toEqual(expect.arrayContaining(["subject length", "body length"]));
  });

  it("drafts well inside 30 seconds without a model", async () => {
    const d = await draftCircular(req, { useModel: false });
    expect(d.source).toBe("template");
    expect(d.ms).toBeLessThan(30_000);
  });

  it("uses a valid model draft, and falls back when the model output fails validation", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    const good = templateDraft(req);
    const reply = (obj: unknown) =>
      new Response(JSON.stringify({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(obj) }] } }] }), { status: 200 });

    vi.stubGlobal("fetch", vi.fn(async () => reply({ subject: good.subject, body: good.body })));
    const ai = await draftCircular(req);
    expect(ai.source).toMatch(/^ai:gemini:/);

    vi.stubGlobal("fetch", vi.fn(async () => reply({ subject: "Lecture", body: "This is to inform you about a lecture on some day [DATE] in a hall somewhere on campus." })));
    const fallback = await draftCircular(req);
    expect(fallback.source).toContain("template");
    expect(fallback.body).toContain("22-12-2026");

    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("network down"); }));
    const down = await draftCircular(req);
    expect(down.source).toContain("template");
  });
});
