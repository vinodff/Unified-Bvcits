import { expect, test } from "vitest";
import { dueLabel, matchReasons, rankedMatches, safeListing, sampleProfile } from "./matches";
import { resumeFeedback, sampleResume } from "./matches-feedback";
import { parsePastedResume } from "../../shared/resume/parse-paste";
import { emptySections } from "../../shared/resume/types";

const now = new Date("2026-12-17T18:32:00Z"); // 18 December IST
const web = {
  id: "web", title: "Frontend developer", organization: "Web firm", kind: "internship",
  apply_url: "https://jobs.lever.co/web/1", skills: ["React", "JavaScript", "CSS"],
  discovered_at: now.toISOString(), status: "verified", deadline: "2026-12-18",
};
const hardware = {
  ...web, id: "electronics", title: "Embedded Engineer", skills: ["Arduino", "IoT", "Sensors"],
  apply_url: "https://jobs.lever.co/ece/2",
};

test("sample profile selection changes fit order without accepting arbitrary students", () => {
  const list = [web, hardware];
  expect(sampleProfile("profile-id")).toBe(sampleProfile("web"));
  const best = rankedMatches(list, sampleProfile("web"), now)[0];
  expect(best.opportunity.id).toBe(web.id);
  expect(rankedMatches(list, sampleProfile("hardware"), now)[0].opportunity.id).toBe(hardware.id);
  expect(matchReasons(best.opportunity, best.score.fit, "hi")[0]).toContain("कौशल");
  expect(dueLabel("2026-12-18", "en")).toContain("18 Dec");
});

test("filters retired, untrusted, unverified and already closed listings in IST", () => {
  const list = [web, { ...web, retired_at: now.toISOString() }, { ...web, status: "pending" },
    { ...web, last_check_result: "gone" }, { ...web, deadline: "2026-12-17" },
    { ...web, signals: ["Registration cutoff: " + now.toISOString()] },
    { ...web, apply_url: "https://jobs.lever.co.invalid/apply" }];
  expect(rankedMatches(list, sampleProfile("web"), now)).toHaveLength(1);
  expect(safeListing("javascript:alert(1)")).toBe(false);
  expect(safeListing("https://spoof@jobs.lever.co/apply")).toBe(false);
  expect(safeListing("http://jobs.lever.co/apply")).toBe(false);
});

test("résumé advice responds to content and returns only three localized suggestions", () => {
  const sections = parsePastedResume(sampleResume);
  const blank = resumeFeedback(emptySections(), "en");
  const scored = resumeFeedback(sections, "en");
  expect(scored.score).toBeGreaterThan(blank.score);
  expect(scored.score).toBeLessThan(100);
  expect(scored.suggestions).not.toEqual(blank.suggestions);
  for (const lang of ["en", "te", "hi"] as const) {
    const result = resumeFeedback(sections, lang);
    expect(result.score).toBe(scored.score);
    expect(new Set(result.suggestions).size).toBe(3);
    expect(JSON.stringify(result)).not.toContain("ananya@example.com");
    if (lang !== "en") expect(result.suggestions).not.toEqual(scored.suggestions);
  }
});
