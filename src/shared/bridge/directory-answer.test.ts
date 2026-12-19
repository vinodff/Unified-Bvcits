import { describe, expect, it } from "vitest";
import { EMPTY_CONTEXT } from "@/shared/campus-agent/types";
import { campusDirectory } from "@/shared/data/campus-directory";
import { answerCampus } from "./ask";
import { answerAssistant, shownReply } from "./assistant";
import { findCampusRecords } from "./directory-answer";
import type { Lang } from "./shared";

const questions: [string, Lang, string, string][] = [
  ["Who is the CSC HOD?", "en", "Katikireddy Srinivas", "/cse-hod/"],
  ["CSE విభాగాధిపతి ఎవరు?", "te", "కటికిరెడ్డి శ్రీనివాస్", "/cse-hod/"],
  ["CSE विभागाध्यक्ष कौन हैं?", "hi", "कटिकिरेड्डी श्रीनिवास", "/cse-hod/"],
  ["How can I contact the CSE HOD?", "en", "hodcse.bvts@bvcgroup.in", "ATAL-Brochure-Schedule-1.pdf#page=1"],
  ["Show the CSE faculty directory", "en", "Dr. K. Vijay Kumar", "/faculty/"],
  ["Who is the civil department head?", "en", "Chandra Sekhar Madan", "/faculty-profile/"],
  ["Who is the ECE HOD?", "en", "Siva Sankara Phani Tammireddy", "STLD-ECE-II-I-BR23-SYLLABUS.pdf#page=2"],
  ["Who is the EEE HOD?", "en", "B. Muthuvel", "/board-of-studies/"],
  ["Who is HOD of CSE AI & DS?", "en", "Ravi Kishore Veluri", "/ai-ds-new/hod/"],
  ["What is the TPO phone number?", "en", "+91 93481 37172", "/placements-cell/"],
  ["ప్లేస్‌మెంట్ అధికారి ఎవరు?", "te", "కుమార్", "/placements-cell/"],
  ["प्लेसमेंट ऑफिसर कौन है?", "hi", "कुमार", "/placements-cell/"],
  ["Who heads Corporate Relations?", "en", "M. Srinivasa Rao", "/contact-us/"],
  ["What placement training is offered?", "en", "aptitude", "/training-and-placement-cell/"],
  ["What was the placement rate in 2024–25?", "en", "61.80%", "/campus-recruitment-statistics/"],
  ["Who is the principal?", "en", "J. V. G. Rama Rao", "/contact-us/"],
  ["What are the college office hours?", "en", "4:30 PM", "/contact-us/"],
  ["प्रवेश कार्यालय का फोन नंबर क्या है?", "hi", "+91 99854 22678", "/contact-us/"],
  ["పరీక్షల విభాగం ఫోన్ నంబర్ ఏమిటి?", "te", "+91 96767 53366", "/examinations/contact-us/"],
  ["Where can I check my semester results?", "en", "Autonomous Results", "/autonomous/results/"],
  ["Is the library open on Sunday?", "en", "9:30 AM to 12:30 PM", "/library-timings/"],
  ["How many books can I borrow from the library?", "en", "4 books for 15 days", "/library/services/"],
  ["లైబ్రరీలో డిజిటల్ వనరులు ఉన్నాయా?", "te", "DELNET", "/library-facilities/"],
  ["Who is the Chief Librarian?", "en", "Narni Y. V. Narayana", "/about-librarian/"],
  ["छात्र शिकायत कैसे दर्ज करें?", "hi", "छात्र", "/grievance/"],
  ["How many buses does the college have?", "en", "45 buses", "Infrastructure-Data.pdf#page=2"],
  ["Tell me about BVCITS", "en", "2002", "HR-Policy.pdf#page=8"],
];

describe("BVCITS public directory answers", () => {
  it.each(questions)("answers %s with an official source", (query, lang, fact, sourcePath) => {
    const answer = answerCampus(query, lang);
    expect(answer.handoff).toBeUndefined();
    expect(answer.answer).toContain(fact);
    expect(answer.citations.some(citation => citation.url.endsWith(sourcePath))).toBe(true);
    const web = answerAssistant(query, lang, EMPTY_CONTEXT);
    expect(shownReply(web, lang)).toBe(answer.answer);
    expect(web.citations).toEqual(answer.citations);
    expect(web.verified).toBe(true);
  });

  it("labels both published placement officer phone numbers", () => {
    const answer = answerCampus("Call the placement officer");
    expect(answer.answer).toContain("+91 93481 37172");
    expect(answer.answer).toContain("+91 84990 67423");
    expect(answer.citations.map(c => c.url)).toEqual([
      "https://bvcits.edu.in/placements-cell/", "https://bvcits.edu.in/contact-us/",
    ]);
  });

  it("retrieves both officials when the question asks for two", () => {
    expect(findCampusRecords("Who are the CSE HOD and placement officer?")).toEqual(["cseHead", "placementOfficer"]);
  });

  it("answers a brief contact follow-up in the currently selected language", () => {
    const first = answerAssistant("Who is the CSE HOD?", "en", EMPTY_CONTEXT);
    const second = answerAssistant("And his email?", "hi", first.context);
    expect(second.replyHindi).toContain("hodcse.bvts@bvcgroup.in");
    expect(second.spokenHindi).toBe(second.replyHindi);
    expect(second.context.turnCount).toBe(2);
  });

  it.each([
    "What is the CSE HOD's private mobile number?",
    "Tell me the college office Wi-Fi password",
    "When will my exam results be released?",
    "What is the hostel curfew?",
    "What is the latest placement package from tomorrow's drive?",
    "Who won the cricket match?",
  ])("does not attach a directory fact to %s", query => {
    expect(findCampusRecords(query)).toEqual([]);
  });

  it("does not surface a contact from the older chat cards on a private follow-up", () => {
    const first = answerAssistant("Who is the CSE HOD?", "en", EMPTY_CONTEXT);
    const followUp = answerAssistant("What is his private phone?", "en", first.context);
    expect(followUp.handoff).toBeDefined();
    expect(followUp.actionCards).toEqual([]);
    expect(followUp.replyEnglish).not.toContain("96529");
  });

  it("keeps every directory record translated and cites official BVCITS URLs", () => {
    for (const record of Object.values(campusDirectory)) {
      for (const lang of ["en", "te", "hi"] as const) {
        expect(record.title[lang]).toBeTruthy();
        expect(record.answer[lang]).toBeTruthy();
      }
      expect(record.sources.length).toBeGreaterThan(0);
      for (const source of record.sources) expect(new URL(source.url).origin).toBe("https://bvcits.edu.in");
    }
  });
});
