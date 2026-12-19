import { afterEach, describe, expect, it, vi } from "vitest";
import { discoverPublicBoards } from "./public-boards";

const now = new Date("2026-09-01T12:00:00Z");
const gh = "https://job-boards.greenhouse.io/enterpret/jobs/";
const uuid = "11111111-1111-1111-1111-111111111111";

function greenhouse(id: number) {
  return {
    id,
    absolute_url: gh + id,
    title: "Software Engineering Intern",
    location: { name: "Bengaluru, Onsite" },
    first_published: "2026-08-03T05:52:34-04:00",
    content: "&lt;p&gt;Pursuing a degree in computer science. Work with Python, JavaScript and SQL.&lt;/p&gt;",
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("public employer boards", () => {
  it("reads all three posting formats, checks live application pages and extracts skills", async () => {
    const mock = vi.fn(async (url: string) => {
      if (url.includes("/enterpret/jobs?")) {
        return Response.json({ jobs: [{ ...greenhouse(1), absolute_url: gh + "1?tracking=yes" }] });
      }
      if (url.includes("/postings/Wayground?")) {
        return Response.json([{
          id: uuid, text: "Associate SDE", hostedUrl: "https://jobs.lever.co/Wayground/" + uuid,
          categories: { location: "Bangalore" }, workplaceType: "hybrid",
          lists: [{ text: "Required skills", content: "<li>React, TypeScript</li>" }],
          createdAt: Date.parse("2026-08-10T10:00Z"),
        }]);
      }
      if (url.endsWith("/job-board/airbound")) {
        return Response.json({ jobs: [{
          id: uuid, title: "Mechanical Engineer", location: "India",
          jobUrl: "https://jobs.ashbyhq.com/airbound/" + uuid, employmentType: "Intern",
          descriptionPlain: "Build designs in SolidWorks.", workplaceType: "OnSite", isListed: true,
        }] });
      }
      if (url.startsWith("https://jobs.") || url === gh + "1") {
        return new Response('<script type="application/ld+json">{"@type":"JobPosting","validThrough":"2026-10-01"}</script>Apply');
      }
      return new Response("Unavailable", { status: 503 });
    });
    vi.stubGlobal("fetch", mock);
    const { succeeded, failed, candidates } = await discoverPublicBoards({ now });
    expect(succeeded).toBe(3);
    expect(failed).toBeGreaterThan(0);
    expect(candidates).toHaveLength(3);
    expect(candidates.find((c) => c.organization === "Enterpret")).toMatchObject({
      applyUrl: gh + "1", workMode: "onsite", kind: "internship",
      eligibility: "Pursuing a degree in computer science.",
      skills: expect.arrayContaining(["javascript", "python", "sql"]), postedAt: "2026-08-03",
      deadline: "2026-10-01",
    });
    expect(candidates.find((c) => c.organization === "Wayground")).toMatchObject({
      kind: "job", workMode: "hybrid", skills: expect.arrayContaining(["react", "typescript"]), postedAt: "2026-08-10",
    });
    expect(candidates.find((c) => c.organization === "Airbound")).toMatchObject({
      kind: "internship", workMode: "onsite", skills: ["solidworks"],
    });
    expect(mock).toHaveBeenCalledWith(gh + "1", expect.objectContaining({ redirect: "error", signal: expect.any(AbortSignal) }));
  });

  it("never probes an off-board URL, unlisted job, foreign role, senior vacancy or fee request", async () => {
    const probed: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.includes("/enterpret/jobs?")) {
        return Response.json({ jobs: [
          null, {}, greenhouse(1), greenhouse(1),
          { ...greenhouse(2), absolute_url: "https://untrusted.example/enterpret/jobs/2" },
          { ...greenhouse(3), absolute_url: gh + "999" },
          { ...greenhouse(4), absolute_url: gh.replace("enterpret", "other") + "4" },
          { ...greenhouse(5), isListed: false },
          { ...greenhouse(6), location: { name: "Berlin" }, content: "Our company also has offices in India." },
          { ...greenhouse(7), title: "Senior Engineer" },
          { ...greenhouse(8), content: "About us ".repeat(90) + "Registration fee required." },
          { ...greenhouse(9), application_deadline: "2026-08-01" },
          { ...greenhouse(10), absolute_url: gh.replace("https:", "http:") + "10" },
        ] });
      }
      if (url.startsWith("https://api.") || url.startsWith("https://boards-api.")) return Response.json({});
      probed.push(url);
      return new Response("Apply");
    });
    const { candidates } = await discoverPublicBoards({ now });
    expect(probed).toEqual([gh + "1"]);
    expect(candidates).toHaveLength(1);
  });

  it("omits failed, closed, blank and blocked pages without losing live siblings", async () => {
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.includes("/enterpret/jobs?")) return Response.json({ jobs: [1, 2, 3, 4, 5].map(greenhouse) });
      if (url === gh + "1") return new Response("Applications are closed");
      if (url === gh + "2") return new Response("Forbidden", { status: 403 });
      if (url === gh + "3") return new Response("");
      if (url === gh + "5") return new Response("Apply");
      throw new Error("Network timeout");
    });
    const { candidates } = await discoverPublicBoards({ now });
    expect(candidates.map((c) => c.applyUrl)).toEqual([gh + "5"]);
  });

  it("starts no requests after the discovery deadline", async () => {
    const mock = vi.fn();
    vi.stubGlobal("fetch", mock);
    expect((await discoverPublicBoards({ now, deadline: Date.now() - 1 })).candidates).toEqual([]);
    expect(mock).not.toHaveBeenCalled();
  });
});
