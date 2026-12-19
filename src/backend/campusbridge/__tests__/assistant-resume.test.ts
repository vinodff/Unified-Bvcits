import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db";
import { answerQuestion, departmentsIn, getIndex, search, terms, toSpoken } from "../assistant/answer";
import { knowledgeBasePassages, amountOf } from "../assistant/corpus";
import { runAssistantEval } from "../assistant/eval";
import { detectLanguage, indicContentWords, translateTerms } from "../assistant/glossary";
import { offices, routeToOffice } from "../assistant/offices";
import { formatAnswerForTelegram, handleTelegramUpdate } from "../assistant/telegram-bot";
import { resumeFeedback } from "../resume-feedback";
import { freshDb } from "./helpers";

describe("assistant retrieval", () => {
  it("detects language and maps Telugu/Hindi words onto English terms", () => {
    expect(detectLanguage("CSE ఫీజు ఎంత?")).toBe("te");
    expect(detectLanguage("फीस कितनी है")).toBe("hi");
    expect(detectLanguage("fee?")).toBe("en");
    expect(translateTerms("కాకినాడ బస్సు ఫీజు ఎంత?")).toEqual(expect.arrayContaining(["kakinada", "bus", "fee"]));
    expect(indicContentWords("CSE ఫీజు ఎంత?")).toEqual(["ఫీజు"]);
    expect(departmentsIn("Who is the ECE HOD?")).toEqual(["ECE"]);
    expect(terms("B.Tech fee ₹43,000")).toEqual(expect.arrayContaining(["btech", "fee", "43000"]));
  });

  it("builds trilingual passages from the grounded knowledge base without re-typing facts", () => {
    const passages = knowledgeBasePassages();
    expect(passages.length).toBeGreaterThan(25);
    const hostel = passages.find((p) => p.id.startsWith("fees") && p.keywords.includes("hostel"))!;
    expect(hostel.text.en).toContain("55,000");
    expect(hostel.text.te).toContain("55,000");
    expect(hostel.text.hi).toContain("55,000");
    expect(amountOf("₹70,000 – ₹1,20,000 / year (branch dependent)")).toBe("₹70,000 – ₹1,20,000");
  });

  it("answers with citations in the asker's language", async () => {
    const te = await answerQuestion(null, "CSE HOD ఎవరు?", { usePolish: false });
    expect(te.lang).toBe("te");
    expect(te.answer).toContain("విభాగాధిపతి");
    expect(te.answer).toContain("కటికిరెడ్డి శ్రీనివాస్");
    expect(te.citations[0]).toMatchObject({ n: 1, href: "https://bvcits.edu.in/departments/computer-science-engineering/cse-hod/" });
    expect(te.handoff).toBeNull();
    expect(te.spoken).not.toMatch(/\[\d\]/);

    const hi = await answerQuestion(null, "हॉस्टल फीस कितनी है?", { usePolish: false });
    expect(hi.answer).toContain("55,000");
    expect(hi.citations[0].title).toBe("शुल्क संरचना");
  });

  it("hands over to the right office with contact details when unsure", async () => {
    const a = await answerQuestion(null, "What is the dress code for the lab?", { usePolish: false });
    expect(a.mode).toBe("handoff");
    expect(a.citations).toEqual([]);
    expect(a.handoff?.phone).toMatch(/\d{5}/);
    expect(a.handoff?.email).toContain("@");
    expect(routeToOffice("refund of revaluation fee").id).toBe("exams");
    expect(routeToOffice("bus pass lost").id).toBe("transport");
    expect(routeToOffice("random").id).toBe("general");
    expect(offices().every((o) => o.viaReception)).toBe(true);
  });

  it("R3.2 + NFR.1: ≥ 85% of the 30 test questions correct, each under 5 seconds", async () => {
    const r = await runAssistantEval();
    expect(r.total).toBe(30);
    expect(r.rows.filter((x) => x.lang === "te")).toHaveLength(15);
    expect(r.accuracy).toBeGreaterThanOrEqual(0.85);
    expect(r.maxLatencyMs).toBeLessThan(5_000);
  });

  it("strips URLs and markup for speech", () => {
    expect(toSpoken("See https://x.org/a and /students/results **now**")).toBe("See and now");
  });

  it("uses shared public contacts and includes their source links in Telegram", async () => {
    const a = await answerQuestion(null, "Who is the CSC HOD and placement officer?", { usePolish: false });
    expect(a.answer).toContain("Katikireddy Srinivas");
    expect(a.answer).toContain("A. P. V. D. L. Kumar");
    expect(a.mode).toBe("extractive");
    expect(formatAnswerForTelegram(a)).toContain('href="https://bvcits.edu.in/placements-cell/"');
  });
});

describe("assistant with published circulars + Telegram bot", () => {
  let db: Db;
  beforeAll(async () => {
    db = await freshDb();
  });
  afterAll(async () => {
    await db.close();
  });

  it("indexes published circulars as campus documents", async () => {
    const staff = (await db.query<{ id: string }>("select id from cb_users where email = 'staff.cse@example.com'"))[0];
    const hod = (await db.query<{ id: string }>("select id from cb_users where email = 'hod.cse@example.com'"))[0];
    await db.query(
      `insert into cb_circulars (ref_no, title, subject, body, department, audience, category, status, request, draft_source, draft_ms, requested_by, approved_by, approved_at, publish_at, published_at)
       values ('BVCITS/CSE/CIR/2026/099', 'Hackathon', 'Inter-department Hackathon – Reg.', 'The inter-department hackathon will be held in the Ada Lovelace Lab on 23-12-2026.', 'CSE', 'students', 'event', 'PUBLISHED', '{}'::jsonb, 'template', 1, $1, $2, now(), now(), now())`,
      [staff.id, hod.id],
    );
    const index = await getIndex(db);
    expect(index.passages.some((p) => p.p.docId.startsWith("circular-"))).toBe(true);
    const a = await answerQuestion(db, "Where is the inter-department hackathon held?", { usePolish: false });
    expect(a.answer).toContain("Ada Lovelace Lab");
    expect(a.citations[0].href).toMatch(/^\/campusbridge\/circulars\//);
    expect(search(index, "", 3)).toEqual([]);
  });

  it("answers Telegram messages and links accounts with a one-time code", async () => {
    expect(await handleTelegramUpdate(db, {})).toBeNull();
    const start = await handleTelegramUpdate(db, { message: { chat: { id: 42 }, text: "/start" } });
    expect(start?.text).toContain("CampusBridge");
    const q = await handleTelegramUpdate(db, { message: { chat: { id: 42 }, text: "కౌన్సెలింగ్ కోడ్ ఏమిటి?" } });
    expect(q?.chatId).toBe("42");
    expect(q?.text).toContain("BVTS");
    expect(q?.text).toContain("మూలాలు");

    const student = (await db.query<{ id: string }>("select id from cb_users where role = 'student' limit 1"))[0];
    await db.query("insert into cb_telegram_links (code, user_id, expires_at) values ('123456', $1, now() + interval '5 minutes')", [student.id]);
    const linked = await handleTelegramUpdate(db, { message: { chat: { id: 777 }, text: "/link 123456" } });
    expect(linked?.text).toContain("Linked");
    const row = await db.query<{ telegram_chat_id: string }>("select telegram_chat_id from cb_users where id = $1", [student.id]);
    expect(row[0].telegram_chat_id).toBe("777");
    const again = await handleTelegramUpdate(db, { message: { chat: { id: 777 }, text: "/link 123456" } });
    expect(again?.text).toContain("invalid or expired");
    expect((await handleTelegramUpdate(db, { message: { chat: { id: 1 }, text: "/link" } }))?.text).toContain("Usage");
    expect((await handleTelegramUpdate(db, { message: { chat: { id: 1 }, text: "/lang te" } }))?.text).toContain("తెలుగు");
    expect((await handleTelegramUpdate(db, { message: { chat: { id: 1 }, text: "/foo" } }))?.text).toContain("Unknown");
  });

  it("formats handoffs for Telegram with a tappable number", async () => {
    const a = await answerQuestion(null, "What is the dress code?", { usePolish: false });
    expect(formatAnswerForTelegram(a)).toContain('<a href="tel:');
  });
});

describe("resume feedback (R2.4)", () => {
  const RESUME = `Ananya K
ananya@example.com | +91 90000 00001

SUMMARY
Student.

EDUCATION
BVCITS — B.Tech CSE, 2023 – 2027, CGPA 8.1

PROJECTS
College Event Website — HTML, CSS, JavaScript
- Worked on the college event website
- Responsible for the registration form

SKILLS
HTML, CSS, JavaScript
`;

  it("scores out of 100 with exactly three specific improvements", () => {
    const f = resumeFeedback(RESUME, { role: "web" });
    expect(f.score).toBeGreaterThanOrEqual(0);
    expect(f.score).toBeLessThanOrEqual(100);
    expect(f.improvements).toHaveLength(3);
    const text = f.improvements.map((i) => `${i.title} ${i.detail}`).join(" ");
    // Specific: names missing skills from the target and quotes the student's own weak bullet.
    expect(text).toMatch(/react|node\.js|git|rest/i);
    expect(text).toContain("“");
    expect(new Set(f.improvements.map((i) => i.id)).size).toBe(3);
  });

  it("uses a pasted job description when given, and still returns three for a strong resume", () => {
    const strong = `${RESUME}\nEXPERIENCE\nSample Labs — Intern, 2026\n- Built a React dashboard used by 300 students\n- Reduced page load time by 40% with code splitting\n\ngithub.com/ananya`;
    const f = resumeFeedback(strong, { jobDescription: "We need React, JavaScript, HTML and CSS skills for a frontend intern." });
    expect(f.targetLabel).toBe("the job description you pasted");
    expect(f.improvements).toHaveLength(3);
  });
});
