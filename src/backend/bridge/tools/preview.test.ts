import { describe, expect, it } from "vitest";
import { examples, exams, profiles, reminder, reviewResume, sampleResume, sampleResumes } from "@/shared/bridge/tools/model";
import { sampleMatches } from "./opportunities";
import { runPreview } from "./run";

const today = new Date("2026-11-02T01:00:00Z");

// Hand-labelled synthetic relevance judgments based on a student's intended
// projects. Labels are independent of the scorer, source, and deadline.
const cases: [string, string, string[]][] = [
  ["CSE", "React, TypeScript", ["charts", "ui", "api", "dashboard"]],
  ["CSE", "JavaScript, HTML, CSS", ["dashboard", "ui", "sprint", "api"]],
  ["CSE", "React, SQL, Git", ["sql", "charts", "api", "ui", "dashboard"]],
  ["CSE", "Python, SQL, Pandas", ["insights", "lab", "sql", "api", "forecast"]],
  ["MCA", "JavaScript, React, TypeScript", ["dashboard", "charts", "ui", "api"]],
  ["AI & DS", "Machine learning, Python", ["vision", "forecast", "insights", "lab"]],
  ["AI & DS", "Statistics, SQL, Excel", ["sql", "insights", "lab", "forecast", "market"]],
  ["AI & DS", "Pandas, Statistics", ["lab", "insights", "forecast", "sql"]],
  ["AI & DS", "Computer vision, Python", ["vision", "forecast", "lab", "insights"]],
  ["AI & DS", "SQL, Business analysis", ["accounts", "sql", "insights", "market", "api"]],
  ["ECE", "Embedded systems, C", ["sensor", "robot", "firmware", "boards"]],
  ["ECE", "Verilog, VLSI, Electronics", ["chip", "boards", "robot", "sensor"]],
  ["ECE", "IoT, C", ["firmware", "boards", "robot", "sensor"]],
  ["ECE", "Electronics, PCB design", ["boards", "robot", "chip", "sensor"]],
  ["EEE", "C, Embedded systems, IoT", ["robot", "sensor", "firmware", "boards"]],
  ["MBA", "Marketing, Excel", ["market", "brand", "social", "accounts", "pitch"]],
  ["MBA", "Sales, Public speaking", ["brand", "pitch", "social"]],
  ["MBA", "Business analysis, SQL", ["market", "accounts", "sql", "insights"]],
  ["MBA", "Finance, Communication", ["pitch", "social", "accounts", "brand"]],
  ["MBA", "Excel, Statistics", ["market", "accounts", "sql", "forecast", "lab"]],
];

describe("Campus tool previews", () => {
  it("measures synthetic precision at five over 20 labelled profiles", () => {
    expect(cases).toHaveLength(20);
    const totals = cases.map(([department, skills, expected]) => {
      const matches = sampleMatches(department, skills, today);
      expect(new Set(matches.map((item) => item.id)).size).toBe(5);
      return matches.filter((item) => expected.includes(item.id)).length;
    });
    const precision = totals.reduce((sum, count) => sum + count, 0) / (5 * cases.length);
    console.info(`Synthetic precision@5 for ${cases.length} profiles: ${precision}`);
    expect(precision).toBeGreaterThanOrEqual(0.6);
  });

  it("ranks different skills differently, shows reasons and offers local calendar alarms", () => {
    const [web, embedded] = profiles.map(({ department, skills }) => sampleMatches(department, skills, today));
    expect(web[0].id).not.toBe(embedded[0].id);
    expect(web[0].skills).toContain("React");
    expect(web[0].job).toContain(web[0].title);
    expect(reviewResume(sampleResume, web[0].job).missingSkills).toContain("typescript");
    expect(embedded[0].skills).toContain("IoT");
    expect(new Set(web.map((item) => item.source)).size).toBe(3);
    expect(reminder(web[0], today)).toContain("TRIGGER:-P3D\r\n");
    expect(reminder(web[0], today)).toContain("DTSTART:20261107T123000Z");
  });

  it("scores the pasted résumé and recognizes real gaps even in punctuated lists", () => {
    profiles.forEach((profile, index) => expect(sampleResumes[index]).toContain(profile.name.toUpperCase()));
    const review = reviewResume(sampleResume, examples.resume);
    const stronger = reviewResume(sampleResume.replace("Git", "Git, TypeScript, REST API"), examples.resume);
    expect(review.missingSkills).toEqual(["typescript", "rest api"]);
    expect(stronger.overall).toBeGreaterThan(review.overall);
    expect(stronger.overall).toBeLessThanOrEqual(100);
    expect(stronger.missingSkills).toEqual([]);
  });

  it.each(exams)("returns three practice items for %s", async (exam) => {
    const result = await runPreview("exams", exam, 0);
    if (result?.agent !== "exams") throw new Error("Expected practice questions");
    expect(result.questions).toHaveLength(3);
    for (const question of result.questions) {
      expect(question.sourceType).toBe("seed");
      expect(question.options[question.answer]).toBeTruthy();
    }
  });

  it("grounds the editorial outline and identifies gaps in campaign briefs", async () => {
    const blog = await runPreview("blog", examples.blog, 0);
    if (blog?.agent !== "blog") throw new Error("Expected an outline");
    expect(blog.links[0].href).toBe("/placements-cell");
    expect(blog.sections.length).toBeGreaterThan(3);
    const campaign = await runPreview("marketing", 'A seminar called "VLSI Design".', 0);
    if (campaign?.agent !== "marketing") throw new Error("Expected a campaign plan");
    expect(campaign.missing).toEqual(["What was the date?"]);
    expect(campaign.channels).toHaveLength(3);
  });

  it("rejects unsupported exams, invalid profiles and oversize inputs", async () => {
    expect(await runPreview("exams", "unlisted", 0)).toBeNull();
    expect(await runPreview("opportunities", "IoT", -1)).toBeNull();
    expect(await runPreview("blog", " ", 0)).toBeNull();
    expect(await runPreview("marketing", "x".repeat(601), 0)).toBeNull();
  });
});
