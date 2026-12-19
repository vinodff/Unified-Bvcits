import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { extractText, getDocumentProxy } from "unpdf";
import { answerCampus } from "./ask";
import { answerAssistant, shownReply } from "./assistant";
import { EMPTY_CONTEXT } from "@/shared/campus-agent/types";
import type { Lang } from "./shared";

// Gold answers copied independently from the college directory, fee schedule,
// placement report and department and route records, not from answerCampus.
type Fixture = [question: string, lang: Lang, source: string, expected: string[], office?: string];
const questions: Fixture[] = [
  ["What is our EAPCET counselling code?", "en", "college", ["BVTS"]],
  ["Which village is BVCITS located in?", "en", "college", ["Batlapalem", "Amalapuram"]],
  ["How do I contact the college?", "en", "college", ["+91 99854 22678", "principal@bvcits.edu.in"]],
  ["What is the NAAC grade?", "en", "college", ["NAAC 'A'"]],
  ["How much does B.Tech cost under management quota?", "en", "fees", ["₹70,000", "₹1,20,000"]],
  ["Tell me the fee for MCA", "en", "fees", ["₹45,000", "MCA"]],
  ["Which stops are on the Rajahmundry bus route?", "en", "transport", ["Alamuru", "Jonnada", "Ravulapalem"]],
  ["What is the annual transport fee from Razole?", "en", "transport", ["₹16,000", "Tatipaka"]],
  ["How many faculty members teach ECE?", "en", "departments", ["ECE", "59 faculty"]],
  ["What is the intake for AI and ML?", "en", "departments", ["60 approved seats"]],
  ["What was the highest salary package?", "en", "placements", ["₹38 LPA", "ServiceNow"]],
  ["Which companies recruit students?", "en", "placements", ["Infosys", "DBS Bank"]],
  ["When will my exam results be released?", "en", "college", ["+91 99854 22678"], "Examination cell"],
  ["కళాశాల చిరునామా ఏమిటి?", "te", "college", ["Batlapalem", "533201"]],
  ["కౌన్సెలింగ్ కోడ్ ఏంటి?", "te", "college", ["BVTS"]],
  ["ఫోన్ నంబర్ చెప్పండి", "te", "college", ["+91 99854 22678"]],
  ["హాస్టల్ ఫీజు ఎంత?", "te", "fees", ["₹55,000", "భోజనం"]],
  ["బీటెక్ ఫీజు ఎంత?", "te", "fees", ["₹43,000", "EAPCET"]],
  ["MBA ఫీజు చెప్పండి", "te", "fees", ["₹35,000", "MBA"]],
  ["కాకినాడ బస్సు ఫీజు ఎంత?", "te", "transport", ["₹22,000", "Yanam"]],
  ["అమలాపురం బస్సు రూట్ చెప్పండి", "te", "transport", ["Clock Tower", "Black Bridge"]],
  ["CSEలో ఎన్ని సీట్లు ఉన్నాయి?", "te", "departments", ["180", "సీట్లు"]],
  ["CSE అధ్యాపకుల సంఖ్య ఎంత?", "te", "departments", ["53 అధ్యాపకులు"]],
  ["సగటు ప్యాకేజీ ఎంత?", "te", "placements", ["సగటు ₹4 LPA"]],
  ["ప్లేస్‌మెంట్ కంపెనీలు ఏవి?", "te", "placements", ["Infosys", "Accenture"]],
  ["పరీక్ష ఫలితాలు ఎప్పుడు వస్తాయి?", "te", "college", ["+91 99854 22678"], "పరీక్షల విభాగం"],
  ["कॉलेज का पता क्या है?", "hi", "college", ["Batlapalem", "533201"]],
  ["छात्रावास की फीस कितनी है?", "hi", "fees", ["₹55,000", "भोजन"]],
  ["CSE में कितनी सीटें हैं?", "hi", "departments", ["180", "सीटें"]],
  ["पुस्तकालय कब खुलता है?", "hi", "https://bvcits.edu.in/library/library-timings/", ["8:00", "9:30"]],
];
const citationUrl = (source: string) => source.startsWith("https://") ? source : "/campus-records#" + source;

describe("CampusBridge assistant", () => {
  it("cites the original page for counts in the campus infrastructure report", async () => {
    const pdf = await getDocumentProxy(new Uint8Array(await readFile("public/documents/Infrastructure-Data.pdf")));
    const { text } = await extractText(pdf);
    expect(text[1]).toMatch(/No of Laboratories\s*:\s*46/);
    expect(text[1]).toMatch(/No of Class Rooms\s*:\s*50/);
    for (const [query, expected] of [
      ["How many laboratories does the college have?", "46"],
      ["తరగతి గదులు ఎన్ని?", "50"],
      ["छात्रावास की क्षमता कितनी है?", "150"],
    ]) {
      const answer = answerCampus(query);
      expect(answer.answer).toContain(expected);
      expect(answer.citations[0]?.url).toMatch(/Infrastructure-Data\.pdf#page=2$/);
    }
  });
  it("reports retrieval accuracy and latency for 30 multilingual questions", () => {
    const failures: string[] = [];
    const timings = questions.map(([query, lang, source, expected, office]) => {
      const start = performance.now();
      const result = answerCampus(query);
      const elapsed = performance.now() - start;
      if (result.language !== lang || result.handoff?.office !== office ||
          !result.citations.some(c => c.url === citationUrl(source) && c.title) ||
          !expected.every(fragment => result.answer.includes(fragment))) failures.push(query + " → " + result.answer);
      return elapsed;
    }).sort((a, b) => a - b);
    expect(questions).toHaveLength(30);
    const accuracy = (questions.length - failures.length) / questions.length;
    console.info("R3 local retrieval", {
      correct: questions.length - failures.length, total: questions.length,
      accuracy: (accuracy * 100).toFixed(1) + "%", p95ms: timings[28], maxMs: timings[29], failures,
    });
    expect(accuracy).toBeGreaterThanOrEqual(0.85);
    expect(timings[29]).toBeLessThan(5000);
  });
  it("the web chat assistant shows the same verified answers, sources and office contacts", () => {
    const failures: string[] = [];
    for (const [query, lang, source, expected, office] of questions) {
      const answer = answerAssistant(query, lang, EMPTY_CONTEXT);
      // What the student sees: the reply plus, when the records cannot answer, the office card.
      const seen = shownReply(answer, lang) + " " + (answer.handoff ? answer.handoff.phone + " " + answer.handoff.email : "");
      if (answer.handoff?.office !== office || !answer.citations.some(c => c.url === citationUrl(source)) ||
          !expected.every(fragment => seen.includes(fragment))) failures.push(query + " → " + seen);
    }
    const accuracy = (questions.length - failures.length) / questions.length;
    console.info("R3 web chat", { correct: questions.length - failures.length, total: questions.length, failures });
    expect(accuracy).toBeGreaterThanOrEqual(0.85);
  });
  it("never shows a fee card for a different programme than the verified answer", () => {
    const answer = answerAssistant("How much does B.Tech cost under management quota?", "en", EMPTY_CONTEXT);
    expect(answer.replyEnglish).toContain("₹70,000");
    expect(answer.actionCards.filter(card => card.type === "fee_breakdown")).toEqual([]);
    expect(answer.detailEnglish ?? "").not.toContain("MBA");
  });
  it.each([
    ["I need a fee refund", "Accounts office"],
    ["Is there a bus to Hyderabad?", "Transport office"],
    ["What is the last date for admissions?", "Admissions office"],
    ["Please tell me my marks", "Examination cell"],
    ["What is the weather tomorrow?", "College office"],
    ["What is the CSE HOD's personal number?", "CSE department"],
  ])("hands off unsupported questions without guessing – %s", (question, office) => {
    const response = answerCampus(question);
    expect(response.handoff).toEqual({ office, phone: "+91 99854 22678", email: "principal@bvcits.edu.in" });
    expect(response.answer).toContain("couldn't verify");
  });
  it("respects the user's selected reply language", () => {
    expect(answerCampus("MCA fees", "te").answer).toContain("వార్షిక ఫీజు");
    expect(answerCampus("MBA fees", "hi").answer).toContain("वार्षिक शुल्क");
  });
  it("cites actual admissions and department routes alongside the local records", () => {
    const admission = answerCampus("How can I apply for lateral entry?");
    expect(admission.answer).toContain("AP ECET");
    expect(admission.citations.map(c => c.url)).toContain("/admissions");
    const syllabus = answerCampus("Where is the CSE syllabus?");
    expect(syllabus.citations.map(c => c.url)).toContain("/departments/computer-science-engineering/syllabus");
  });
  it("distinguishes handbook details from unknown hostel policies", () => {
    expect(answerCampus("Are separate hostels available?").answer).toContain("separate hostels");
    expect(answerCampus("What is the hostel curfew?").handoff?.office).toBe("Hostel office");
  });
  it("does not confuse a login code or a personal request with the admissions code", () => {
    expect(answerCampus("Tell me my login code").handoff?.office).toBe("College office");
    expect(answerCampus("What is the dress code?").handoff?.office).toBe("College office");
  });
  it("shows the programme list and declines unverified department placement statistics", () => {
    expect(answerCampus("What courses do you offer?").answer).toContain("AI & DS");
    expect(answerCampus("CSE placement package in 2024").handoff?.office).toBe("Placement cell");
  });
});
