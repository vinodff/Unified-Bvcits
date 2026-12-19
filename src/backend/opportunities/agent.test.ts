import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, expect, it, vi } from "vitest";
import { collectDiscovery, fromJobPosting, runDiscovery } from "./discover";
import { discoverPublicBoards } from "./public-boards";
import { discoverPublicEvents } from "./public-events";
import { startRun } from "./runs";
import { verifyCandidate } from "./verify";

vi.mock("server-only", () => ({}));
vi.mock("./public-boards", () => ({ discoverPublicBoards: vi.fn() }));
vi.mock("./public-events", () => ({ discoverPublicEvents: vi.fn() }));
afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });

const now = new Date("2026-12-18T16:00:00Z");
const candidate = {
  title: "Software Engineer Intern", kind: "internship" as const,
  organization: "Example", location: "Bengaluru, India",
  applyUrl: "https://jobs.lever.co/example/job-1",
};

it("works without AI keys when one source fails and upserts each URL once", async () => {
  vi.stubEnv("OPENAI_API_KEY", "");
  vi.stubEnv("GEMINI_API_KEY", "");
  vi.mocked(discoverPublicEvents).mockRejectedValue(new Error("unavailable"));
  vi.mocked(discoverPublicBoards).mockResolvedValue({
    succeeded: 1, failed: 0, candidates: [
      candidate, { ...candidate, applyUrl: candidate.applyUrl + "?utm_source=company" },
      { ...candidate, deadline: "2026-02-31" },
    ],
  });
  const batch = await collectDiscovery(now);
  expect(batch.warnings).toContain("Student events unavailable");
  const table = {
    upsert: vi.fn().mockResolvedValue({ error: null }),
    update: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
    is: vi.fn().mockResolvedValue({ error: null }),
  };
  const client = { from: () => table } as unknown as SupabaseClient;
  const result = await runDiscovery(client, { now, runId: "run", collect: async () => batch });
  expect(result).toMatchObject({ verified: 1, rejected: 1, duplicates: 1 });
  expect(table.upsert.mock.calls[0][0]).toEqual([
    expect.objectContaining({ title: candidate.title, last_seen_run: "run", corroborations: 1 }),
  ]);
  expect(table.is).toHaveBeenCalledWith("first_seen_run", null);
});

it("does not classify full-time roles by the query or overlook late experience requirements", () => {
  const listing = fromJobPosting({
    title: "Software Engineer", hiringOrganization: "Example", employmentType: "FULL_TIME",
    description: "About our company. ".repeat(40) + "Requires 5+ years of experience.",
  }, { kind: "internship", plan: "internship", title: "", url: candidate.applyUrl });
  expect(listing?.kind).toBe("job");
  const result = verifyCandidate({ ...candidate, kind: "job", title: listing!.title!, description: listing!.description }, { now, reachability: "ok" });
  expect(result.status).toBe("rejected");
});

it("respects exact registration cutoffs even on the same calendar day", () => {
  const result = verifyCandidate({ ...candidate, deadline: "2026-12-18", closesAt: now.toISOString() }, { now, reachability: "ok" });
  expect(result.status).toBe("rejected");
});

it("does not reopen an active run on double click but can recover a stale run", async () => {
  const running = { id: "run", status: "running", started_at: now.toISOString() };
  const table = {
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis(), maybeSingle: vi.fn().mockResolvedValue({ data: running }),
  };
  const client = { from: () => table } as unknown as SupabaseClient;
  expect((await startRun(client, { trigger: "manual", force: true, now })).reused).toBe(true);
  expect(table.update).not.toHaveBeenCalled();
  const later = new Date(now.getTime() + 7 * 60_000);
  expect((await startRun(client, { trigger: "manual", now: later })).reused).toBe(false);
  expect(table.eq).toHaveBeenCalledWith("started_at", now.toISOString());
});
