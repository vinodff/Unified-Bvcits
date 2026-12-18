import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db";
import { endOfDateRange, inferBranches, inferKind, inferYears, parseHumanDate, reachableFromIndia, stripHtml } from "../opportunities/feeds/common";
import { parseCsv, parseCuratedCsv } from "../opportunities/feeds/curated";
import { parseDevpost } from "../opportunities/feeds/devpost";
import { deadlineFromText, parseRss } from "../opportunities/feeds/rss";
import { parseUnstop } from "../opportunities/feeds/unstop";
import { feedHealth, runFeeds } from "../opportunities/ingest";
import { eligible, rankForProfile } from "../opportunities/matcher";
import { precisionAtK, runMatchingEval, toCbOpportunity } from "../opportunities/eval";
import { EVAL_OPPORTUNITIES } from "../opportunities/eval-data";
import { conceptsIn, stem, tokenize } from "../opportunities/text";
import type { FeedAdapter } from "../opportunities/types";
import { freshDb } from "./helpers";

// Fixtures mirror the SHAPE of each source's public JSON (values are invented test data).
const UNSTOP_FIXTURE = {
  data: {
    current_page: 1,
    data: [
      {
        id: 1234567,
        title: "Sample AI Hackathon 2027",
        public_url: "hackathons/sample-ai-hackathon-2027-1234567",
        seo_url: "https://unstop.com/hackathons/sample-ai-hackathon-2027-1234567",
        type: "hackathons",
        organisation: { name: "Sample Institute" },
        regnRequirements: { end_regn_dt: "2027-01-15T23:59:00+05:30" },
        filters: [{ name: "Engineering Students" }, { name: "3rd year" }, { name: "Computer Science" }],
        required_skills: [{ skill_name: "Python" }, { skill_name: "Machine Learning" }],
        details: "<p>Build <b>AI</b> solutions.</p>",
        region: "online",
      },
      { id: 2, title: "", seo_url: "https://unstop.com/x-2" },
      { id: 3, title: "Bad link", seo_url: "https://evil.example.com/phish" },
    ],
  },
};

const DEVPOST_FIXTURE = {
  hackathons: [
    { id: 1, title: "Global Online Hack", url: "https://global.devpost.com/", organization_name: "Sample Org", open_state: "open", displayed_location: { location: "Online" }, submission_period_dates: "Dec 18, 2026 - Jan 10, 2027", themes: [{ id: 1, name: "Machine Learning/AI" }], prize_amount: "$<span>5,000</span>" },
    { id: 2, title: "Birmingham In-Person", url: "https://bham.devpost.com/", organization_name: "Uni", isOpen: "open", displayed_location: "Birmingham City University", submission_period_dates: "May 18 - 19, 2026", themes: [] },
    { id: 3, title: "Ended", url: "https://ended.devpost.com/", open_state: "ended", displayed_location: { location: "Online" }, submission_period_dates: "Nov 01 - Dec 15, 2026" },
    { id: 4, title: "Hyderabad Hack", url: "https://hyd.devpost.com/", open_state: "open", displayed_location: { location: "Hyderabad, India" }, submission_period_dates: "Jan 05 - 06, 2027", themes: [{ id: 2, name: "Web" }] },
  ],
};

const RSS_FIXTURE = `<?xml version="1.0"?><rss><channel>
<item><title>Python Developer internship at Sample Startup</title><link>https://example.org/i/1</link>
<description><![CDATA[Work from home. Apply by 20 Dec 2026. Skills: Python, Django.]]></description><guid>i-1</guid></item>
<item><title>No link item</title></item>
</channel></rss>`;

const ATOM_FIXTURE = `<feed><entry><title>Sample Robotics Challenge</title><link href="https://example.org/r/1"/><summary>Embedded systems contest for ECE students. Deadline: Jan 5, 2027</summary><id>r1</id></entry></feed>`;

describe("feed parsers", () => {
  it("parses Unstop listings and drops ones without a title or an unstop.com link", () => {
    const items = parseUnstop(UNSTOP_FIXTURE, "hackathon");
    expect(items).toHaveLength(1);
    const it0 = items[0];
    expect(it0).toMatchObject({ source: "unstop", externalId: "1234567", organization: "Sample Institute", kind: "hackathon", deadline: "2027-01-15", mode: "online" });
    expect(it0.skills).toEqual(["python", "machine learning"]);
    expect(it0.years).toEqual([3]);
    expect(it0.branches).toContain("CSE");
    expect(it0.description).toBe("Build AI solutions.");
    expect(parseUnstop({}, "internship")).toEqual([]);
  });

  it("parses Devpost, keeps online + India, drops closed and unreachable in-person events", () => {
    const items = parseDevpost(DEVPOST_FIXTURE);
    expect(items.map((i) => i.externalId)).toEqual(["1", "4"]);
    expect(items[0].deadline).toBe("2027-01-10");
    expect(items[0].description).toContain("Prizes: $ 5,000");
    expect(items[1].mode).toBe("offline");
    expect(parseDevpost({ nope: true })).toEqual([]);
  });

  it("parses RSS and Atom feeds", () => {
    const rss = parseRss(RSS_FIXTURE, "https://example.org/feed");
    expect(rss).toHaveLength(1);
    expect(rss[0]).toMatchObject({ organization: "Sample Startup", kind: "internship", deadline: "2026-12-20", mode: "online" });
    const atom = parseRss(ATOM_FIXTURE);
    expect(atom[0]).toMatchObject({ applyUrl: "https://example.org/r/1", deadline: "2027-01-05", kind: "competition" });
    expect(atom[0].branches).toContain("ECE");
  });

  it("parses the curated CSV with quotes, comments, lists and relative sample deadlines", () => {
    const csv = `# comment line, ignored\nid,title,organization,kind,skills,years,branches,deadline,deadline_in_days,mode,location,apply_url,eligibility,description,sample\na1,"Quoted, title",Org,internship,python;sql,3;4,CSE;ECE,,3,online,Online,https://x.org/a,,"He said ""hi""",yes\nb2,Fixed,Org,weird,,,,2027-02-01,,offline,India,https://x.org/b,,,no\nc3,No link,Org,internship,,,,,,,,notaurl,,,\n`;
    const items = parseCuratedCsv(csv, new Date("2026-12-19T06:00:00Z"));
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ title: "Quoted, title", skills: ["python", "sql"], years: [3, 4], branches: ["CSE", "ECE"], deadline: "2026-12-22", isSample: true, description: 'He said "hi"' });
    expect(items[1]).toMatchObject({ kind: "competition", deadline: "2027-02-01", isSample: false });
    expect(parseCsv("a,b\r\n1,2\r\n")).toEqual([["a", "b"], ["1", "2"]]);
  });

  it("has robust date/kind/eligibility helpers", () => {
    expect(endOfDateRange("May 18 - 19, 2026")).toBe("2026-05-19");
    expect(endOfDateRange("Nov 01 - Dec 15, 2026")).toBe("2026-12-15");
    expect(endOfDateRange("garbage")).toBeNull();
    expect(parseHumanDate("15 Dec 2026")).toBe("2026-12-15");
    expect(parseHumanDate("15-12-2026")).toBe("2026-12-15");
    expect(deadlineFromText("Last date to apply: 05-01-2027")).toBe("2027-01-05");
    expect(inferKind("Summer internship")).toBe("internship");
    expect(inferKind("National scholarship")).toBe("scholarship");
    expect(inferKind("Data science workshop")).toBe("workshop");
    expect(inferKind("Graduate engineer hiring")).toBe("job");
    expect(inferYears("open to final year and pre-final year")).toEqual([3, 4]);
    expect(inferBranches("open to all branches")).toEqual([]);
    expect(inferBranches("Mechanical and Civil students")).toEqual(["MECH", "CIVIL"]);
    expect(reachableFromIndia("offline", "Boston, USA")).toBe(false);
    expect(reachableFromIndia("offline", "Vijayawada")).toBe(true);
    expect(stripHtml("<p>a &amp; b</p>")).toBe("a & b");
  });
});

describe("feed ingestion", () => {
  let db: Db;
  beforeAll(async () => {
    db = await freshDb();
  });
  afterAll(async () => {
    await db.close();
  });

  it("ingests each feed independently, records runs, and survives a broken feed", async () => {
    const ok: FeedAdapter = { id: "unstop", label: "ok", enabled: () => true, pull: async () => parseUnstop(UNSTOP_FIXTURE, "hackathon") };
    const broken: FeedAdapter = { id: "devpost", label: "broken", enabled: () => true, pull: async () => { throw new Error("HTTP 503"); } };
    const off: FeedAdapter = { id: "rss", label: "off", enabled: () => false, pull: async () => [] };
    const runs = await runFeeds(db, { feeds: [ok, broken, off] });
    expect(runs.map((r) => r.status)).toEqual(["ok", "failed", "disabled"]);
    expect(runs[1].error).toBe("HTTP 503");
    // Re-running upserts instead of duplicating.
    await runFeeds(db, { feeds: [ok] });
    const n = await db.query<{ n: number }>("select count(*)::int as n from cb_opportunities where source = 'unstop'");
    expect(n[0].n).toBe(1);
    const health = await feedHealth(db);
    expect(health.find((h) => h.source === "unstop")?.lastStatus).toBe("ok");
    expect(health.find((h) => h.source === "devpost")?.lastStatus).toBe("failed");
    // The bundled curated sheet was loaded by the seed.
    expect(health.find((h) => h.source === "curated")?.stored).toBeGreaterThanOrEqual(10);
  });
});

describe("matcher", () => {
  it("tokenises with light stemming and detects concepts", () => {
    expect(tokenize("Building React websites with Node.js")).toEqual(expect.arrayContaining(["react", "website", "nodejs"]));
    expect(stem("companies")).toBe("company");
    expect(conceptsIn("Arduino robotics with IoT sensors").has("embedded")).toBe(true);
    expect(conceptsIn("c++ competitive programming").has("cp")).toBe(true);
  });

  it("filters out ineligible and expired opportunities", () => {
    const o = toCbOpportunity(EVAL_OPPORTUNITIES.find((x) => x.id === "e4")!); // ECE, years 3-4
    expect(eligible(o, { department: "ECE", studyYear: 3, skills: [], interests: [] }, "2026-12-19")).toBe(true);
    expect(eligible(o, { department: "CSE", studyYear: 3, skills: [], interests: [] }, "2026-12-19")).toBe(false);
    expect(eligible(o, { department: "ECE", studyYear: 1, skills: [], interests: [] }, "2026-12-19")).toBe(false);
    expect(eligible(o, { department: "ECE", studyYear: 3, skills: [], interests: [] }, "2099-01-01")).toBe(false);
  });

  it("explains its rankings", () => {
    const corpus = EVAL_OPPORTUNITIES.map((o) => toCbOpportunity(o));
    const ranked = rankForProfile(corpus, { department: "CSE", studyYear: 3, skills: ["react", "javascript"], interests: ["web development internships"] }, "2026-12-19");
    expect(ranked[0].opportunity.id.startsWith("w")).toBe(true);
    expect(ranked[0].reasons.join(" ")).toMatch(/skills|interest/);
    expect(ranked[0].score).toBeGreaterThan(ranked[ranked.length - 1].score);
    expect(rankForProfile([], { department: null, studyYear: null, skills: [], interests: [] }, "2026-12-19")).toEqual([]);
  });

  it("computes precision@k", () => {
    expect(precisionAtK(["a", "b", "c", "d", "e"], new Set(["a", "c", "x"]))).toBe(0.4);
    expect(precisionAtK([], new Set(["a"]))).toBe(0);
  });

  it("R2.2: precision@5 is at least 0.6 on the 20 labelled profiles", () => {
    const result = runMatchingEval(5);
    expect(result.profiles).toHaveLength(20);
    for (const p of result.profiles) expect(p.relevantAvailable).toBeGreaterThanOrEqual(5);
    expect(result.meanPrecision).toBeGreaterThanOrEqual(0.6);
  });
});
