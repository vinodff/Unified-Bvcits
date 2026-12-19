import { afterEach, describe, expect, test, vi } from "vitest";
import { discoverPublicEvents } from "./public-events";

const now = new Date("2026-12-18T12:00:00Z");
const registration = {
  reg_status: "STARTED", show_deadline: 1,
  start_regn_dt: "2026-12-01T10:00:00+05:30",
  end_regn_dt: "2027-01-01T00:00:00+05:30",
};
const listing = {
  id: 123, title: "Software Engineering Internship", public_url: "internships/engineering-123",
  status: "LIVE", visibility: "public", isPaid: false, regn_open: 1, regnRequirements: registration,
  end_date: "2027-03-01T10:00:00+05:30",
  organisation: { name: "Example Labs" }, details: "<p>Build APIs &amp; databases.</p>",
  region: "online", jobDetail: { type: "in_office" },
  locations: [{ city: "Bangalore", country: "India" }],
  filters: [{ type: "eligible", name: "Engineering Students" }],
  required_skills: [{ skill_name: "Python" }, { skill: "SQL" }],
};
const contest = {
  contest_name: "Coding contest", contest_code: "START123",
  contest_start_date_iso: "2026-12-20T22:00:00+05:30",
  contest_end_date_iso: "2026-12-21T01:00:00+05:30",
};

function feeds(data: Record<string, unknown>, page = () => new Response("<html>Apply</html>")) {
  const fetch = vi.fn(async (url: string) => {
    const target = new URL(url);
    if (!target.pathname.startsWith("/api/")) return page();
    const category = target.searchParams.get("opportunity") ?? "codechef";
    const items = data[category] ?? [];
    if (items instanceof Error) throw items;
    return Response.json(category === "codechef" ? { future_contests: items } : { data: { data: items } });
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

afterEach(() => vi.unstubAllGlobals());

describe("public opportunities", () => {
  test("uses advertised job mode and actual registration cutoff in India", async () => {
    const fetch = feeds({ internships: [listing] });
    const { candidates, failed } = await discoverPublicEvents({ now });
    expect(failed).toBe(0);
    expect(candidates).toEqual([expect.objectContaining({
      title: listing.title, kind: "internship", organization: "Example Labs",
      applyUrl: "https://unstop.com/internships/engineering-123",
      location: "Bangalore, India", workMode: "onsite", eligibility: "Engineering Students",
      skills: ["Python", "SQL"], description: "Build APIs & databases.", deadline: "2026-12-31",
    })]);
    expect(fetch).toHaveBeenCalledWith(candidates[0].applyUrl, expect.objectContaining({ redirect: "error" }));
  });

  test("filters unsafe URLs, restricted listings, expired registration and scams before probing", async () => {
    const fetch = feeds({ internships: [
      null, { ...listing, public_url: "https://example.org/internships/bad-123" },
      { ...listing, public_url: "internships/../admin-123" }, { ...listing, id: 456 },
      { ...listing, isPaid: true }, { ...listing, regn_open: 0 }, { ...listing, visibility: "private" },
      { ...listing, regnRequirements: { ...registration, end_regn_dt: now.toISOString() } },
      { ...listing, regnRequirements: { ...registration, start_regn_dt: "invalid" } },
      { ...listing, details: "This is an invite-only position." },
      { ...listing, details: "More information. ".repeat(60) + "Pay an application fee." },
      { ...listing, filters: [{ type: "eligible", name: "School Students" }] },
    ] });
    const { candidates, succeeded } = await discoverPublicEvents({ now });
    expect(candidates).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(succeeded);
  });

  test("handles scholarships, hackathons and timed contests across source failures", async () => {
    feeds({
      scholarships: [{ ...listing, title: "STEM Scholarship", public_url: "scholarships/stem-123" }],
      hackathons: [{ ...listing, title: "Hack day", public_url: "hackathons/hack-day-123" }],
      codechef: [contest, { ...contest, contest_code: "../private" }],
      workshops: new Error("offline"), competitions: "malformed feed",
    });
    const { candidates, failed } = await discoverPublicEvents({ now });
    expect(failed).toBe(2);
    expect(candidates.map(row => row.kind).sort()).toEqual(["competition", "hackathon", "scholarship"]);
    expect(candidates.find(row => row.organization === "CodeChef")).toMatchObject({
      applyUrl: "https://www.codechef.com/START123", deadline: "2026-12-21", workMode: "remote",
    });
  });

  test.each([
    [403, "Blocked"], [404, "Not found"], [200, "This position has been filled"], [200, ""],
  ])("skips failed or expired application pages (%s, %s)", async (status, body) => {
    feeds({ internships: [listing] }, () => new Response(body, { status }));
    expect((await discoverPublicEvents({ now })).candidates).toEqual([]);
  });

  test("does not fetch after the run budget expires", async () => {
    const fetch = feeds({});
    const { candidates, succeeded } = await discoverPublicEvents({ now, deadline: Date.now() - 1 });
    expect(candidates).toEqual([]);
    expect(succeeded).toBe(0);
    expect(fetch).not.toHaveBeenCalled();
  });
});
