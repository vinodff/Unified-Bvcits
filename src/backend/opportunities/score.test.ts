import { describe, expect, it } from "vitest";
import { parsePreferences } from "./preferences";
import { daysUntil, rankOpportunities, scoreOpportunity } from "./score";
import type { OpportunityRecord } from "@/shared/opportunities/types";

const NOW = new Date("2026-08-15T00:00:00Z");

function record(overrides: Partial<OpportunityRecord> = {}): OpportunityRecord {
  return {
    id: "00000000-0000-0000-0000-000000000001",
    title: "Software Engineering Intern",
    organization: "Example Corp",
    kind: "internship",
    applyUrl: "https://boards.greenhouse.io/example/jobs/1",
    deadline: "2026-09-15",
    skills: ["python", "backend"],
    status: "verified",
    sourceTier: "official",
    signals: [],
    discoveredAt: "2026-08-14T00:00:00Z",
    corroborations: 1,
    lastCheckedAt: null,
    ...overrides,
  };
}

describe("daysUntil", () => {
  it("returns null when there is no deadline", () => {
    expect(daysUntil(null, NOW)).toBeNull();
  });

  it("counts whole days to the deadline", () => {
    expect(daysUntil("2026-08-18", NOW)).toBe(3);
  });

  it("counts a deadline of today as zero days, not one", () => {
    expect(daysUntil("2026-08-15", NOW)).toBe(0);
  });

  it("returns a negative count for a passed deadline", () => {
    expect(daysUntil("2026-08-10", NOW)).toBeLessThan(0);
  });

  it("expires an entry at midnight in India even when the server is in UTC", () => {
    expect(daysUntil("2026-08-15", new Date("2026-08-15T18:29:59.999Z"))).toBe(0);
    expect(daysUntil("2026-08-15", new Date("2026-08-15T18:30:00.000Z"))).toBe(-1);
  });
});

describe("scoreOpportunity", () => {
  it("scores a matching, urgent, official posting near the top", () => {
    const score = scoreOpportunity(record({ deadline: "2026-08-17" }), { department: "CSE" }, NOW);

    expect(score.total).toBeGreaterThan(70);
    expect(score.breakdown.source).toBe(25);
    expect(score.breakdown.urgency).toBe(20);
  });

  it("gives an aggregator listing less source credit than an official one", () => {
    const official = scoreOpportunity(record(), { department: "CSE" }, NOW);
    const aggregated = scoreOpportunity(record({ sourceTier: "aggregator" }), { department: "CSE" }, NOW);

    expect(aggregated.total).toBeLessThan(official.total);
  });

  it("awards no profile points when the department does not match", () => {
    const score = scoreOpportunity(record(), { department: "Civil" }, NOW);

    expect(score.breakdown.profile).toBe(0);
  });

  it("awards profile points for a department keyword in the title", () => {
    const score = scoreOpportunity(
      record({ title: "Structural Engineering Intern", skills: ["autocad"] }),
      { department: "Civil" },
      NOW
    );

    expect(score.breakdown.profile).toBeGreaterThan(0);
    expect(score.reasons).toContain("Matches Civil");
  });

  it("caps profile points so a keyword-stuffed posting cannot dominate", () => {
    const score = scoreOpportunity(
      record({ skills: ["python", "java", "web", "cloud", "devops", "backend", "frontend"] }),
      { department: "CSE" },
      NOW
    );

    expect(score.breakdown.profile).toBe(30);
  });

  it("never exceeds 100", () => {
    const score = scoreOpportunity(
      record({ deadline: "2026-08-16", skills: ["python", "java", "web"] }),
      { department: "CSE" },
      NOW
    );

    expect(score.total).toBeLessThanOrEqual(100);
  });

  it("handles a student with no department without throwing", () => {
    const score = scoreOpportunity(record(), { department: null }, NOW);

    expect(score.breakdown.profile).toBe(0);
    expect(score.total).toBeGreaterThan(0);
  });

  it("says when something closes today", () => {
    const score = scoreOpportunity(record({ deadline: "2026-08-15" }), { department: "CSE" }, NOW);

    expect(score.reasons).toContain("Closes today");
  });
});

describe("profile fit", () => {
  it("keeps deadlines, source reputation and freshness out of the fit estimate", () => {
    const student = { department: "CSE", resumeSkills: ["Python"] };
    const first = scoreOpportunity(record(), student, NOW);
    const other = scoreOpportunity(record({
      deadline: "2026-08-16", sourceTier: "aggregator", discoveredAt: "2026-05-01",
    }), student, NOW);
    expect(first.fit).toEqual(other.fit);
    expect(first.fit.percent).toBe(68); // 3 department topics and one of two skills.
    expect(first.total).not.toBe(other.total);
  });

  it("normalizes unique skills and explains the gap without treating JavaScript as Java", () => {
    const result = scoreOpportunity(
      record({ skills: [" JavaScript", "JAVA", "JavaScript ", "Machine Learning"] }),
      { department: null, resumeSkills: ["java", "machine   learning"] }, NOW,
    );
    expect(result.fit).toMatchObject({
      percent: 67, matchedSkills: ["JAVA", "Machine Learning"], missingSkills: ["JavaScript"],
    });
  });

  it("compares common aliases once while retaining the listing's spelling", () => {
    const { fit } = scoreOpportunity(
      record({ skills: ["React.js", "ReactJS", "Git Version Control", "JavaScript (JS)", "Node.js"] }),
      { department: null, preferences: parsePreferences({ skills: ["React", "Git", "JS", "NodeJS"] }) }, NOW,
    );
    expect(fit).toMatchObject({
      percent: 100, matchedSkills: ["React.js", "Git Version Control", "JavaScript (JS)", "Node.js"],
      missingSkills: [],
    });
  });

  it("uses complete topic names, with no invented gaps when a résumé is absent", () => {
    const result = scoreOpportunity(
      record({ title: "Paid full-stack internship", skills: ["JavaScript"] }),
      { department: "CSE" }, NOW,
    );
    expect(result.fit).toMatchObject({
      percent: 67, departmentMatches: ["full stack", "javascript"], missingSkills: [],
    });
  });

  it("distinguishes no comparable details from a known mismatch", () => {
    const unknown = record({ title: "Paid internship", skills: [], eligibility: "3rd year students" });
    expect(scoreOpportunity(unknown, { department: "CSE", studyYear: 3 }, NOW).fit.percent).toBeNull();
    expect(scoreOpportunity(record(), { department: null }, NOW).fit.percent).toBeNull();
    expect(scoreOpportunity(record(), { department: "Civil" }, NOW).fit.percent).toBe(0);
  });

  it("compares clear study years and ignores ambiguous requirements", () => {
    const fit = (eligibility: string) => scoreOpportunity(
      record({ eligibility }), { department: "CSE", studyYear: 3 }, NOW,
    ).fit;
    expect(fit("Third-year students only")).toMatchObject({ yearMatches: true, percent: 100 });
    expect(fit("2nd year students only")).toMatchObject({ yearMatches: false, percent: 80 });
    expect(fit("At least 3 years of experience").yearMatches).toBeNull();
    expect(fit("2nd and 3rd year undergraduates").yearMatches).toBeNull();
    expect(fit("2nd year and above").yearMatches).toBeNull();
  });

  it("combines saved skills with the latest résumé and compares each preference once", () => {
    const preferences = parsePreferences({
      skills: ["PYTHON"], preferredRoles: ["Software engineer"], preferredLocations: ["Bengaluru"],
      interests: ["Robotics"], preferredKinds: ["internship"], workModes: ["remote"],
    });
    const { fit } = scoreOpportunity(record({
      description: "Build robotics tools", location: "Bangalore, India", workMode: "hybrid",
      eligibility: "3rd year students",
    }), { department: "CSE", studyYear: 3, preferences, resumeSkills: ["backend", "Python"] }, NOW);
    expect(fit).toMatchObject({
      percent: 95,
      matchedSkills: ["python", "backend"],
      matchedPreferences: ["Robotics", "Software engineer", "Internship", "Bengaluru"],
      unmatchedPreferences: ["work mode"],
      missingSkills: [],
    });
  });

  it("excludes unavailable or inapplicable location, work mode and role criteria", () => {
    const preferences = parsePreferences({
      preferredRoles: ["Architect"], preferredLocations: ["Delhi"], workModes: ["remote"],
    });
    const student = { department: "CSE", preferences };
    const event = record({ kind: "event" });
    expect(scoreOpportunity(event, student, NOW).fit.percent).toBe(100);
    const remote = record({ kind: "event", workMode: "remote", location: "Hyderabad" });
    expect(scoreOpportunity(remote, student, NOW).fit.unmatchedPreferences).toEqual([]);
    expect(scoreOpportunity(remote, student, NOW).fit.matchedPreferences).toEqual(["Remote"]);
  });

  it("matches common role variants to saved roles", () => {
    const preferences = parsePreferences({ preferredRoles: ["Software Engineer"] });
    const opportunity = record({ title: "Software Development Engineer Intern" });
    expect(scoreOpportunity(opportunity, { department: null, preferences }, NOW).fit.matchedPreferences)
      .toEqual(["Software Engineer"]);
  });
});

describe("rankOpportunities", () => {
  it("shows the highest profile fit first for students, using urgency on ties and leaving unscored rows last", () => {
    const soon = record({ id: "soon", deadline: "2026-08-16", skills: ["python", "sql"] });
    const later = record({ id: "later", deadline: "2026-10-15", skills: ["python"] });
    const best = record({ id: "best", deadline: "2026-09-01", skills: ["python"] });
    const unscored = record({ id: "unknown", deadline: "2026-08-15", skills: [] });
    const mismatch = record({ id: "mismatch", deadline: "2026-12-01", skills: ["java"] });
    const ranked = rankOpportunities(
      [soon, later, unscored, mismatch, best], { department: null, resumeSkills: ["python"] }, NOW, "fit",
    );
    expect(ranked.map((row) => row.opportunity.id)).toEqual(["best", "later", "soon", "mismatch", "unknown"]);
  });

  it("ranks by this student's saved skills when other factors are equal", () => {
    const sql = record({ id: "sql", skills: ["SQL"] });
    const java = record({ id: "java", skills: ["Java"] });
    const ranked = rankOpportunities([sql, java], { department: null, resumeSkills: ["JAVA"] }, NOW);
    expect(ranked[0].opportunity.id).toBe("java");
  });

  it("puts the sooner deadline first when everything else is equal", () => {
    const soon = record({ id: "soon", deadline: "2026-08-18" });
    const later = record({ id: "later", deadline: "2026-11-30" });

    const ranked = rankOpportunities([later, soon], { department: "CSE" }, NOW);

    expect(ranked[0].opportunity.id).toBe("soon");
  });

  it("ranks a department match above a non-match with the same deadline", () => {
    const match = record({ id: "match", title: "Backend Developer Intern" });
    const other = record({ id: "other", title: "Structural Site Trainee", skills: [] });

    const ranked = rankOpportunities([other, match], { department: "CSE" }, NOW);

    expect(ranked[0].opportunity.id).toBe("match");
  });

  it("returns an empty array for no input", () => {
    expect(rankOpportunities([], { department: "CSE" }, NOW)).toEqual([]);
  });
});
