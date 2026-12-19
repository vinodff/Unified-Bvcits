import { expect, it, vi } from "vitest";
import { applicationInput, applicationTarget, employerTarget } from "./application";
import {
  applicationStatus, attemptedUrls, beginApplication, finishApplication,
  resetApplication, applicationListing, trackApplication,
} from "../../backend/opportunities/application-server";
import type { SupabaseClient } from "@supabase/supabase-js";

vi.mock("server-only", () => ({}));

const id = "00000000-1111-2222-3333-444444444444";
const url = "https://jobs.lever.co/fixture/" + id;

it("allows only canonical hosted job paths for automation", () => {
  expect(applicationTarget(url)?.formUrl).toBe(url + "/apply");
  const ashby = "https://jobs.ashbyhq.com/demo/" + id;
  expect(applicationTarget(ashby)?.formUrl).toBe(ashby + "/application");
  const greenhouse = "https://job-boards.greenhouse.io/demo/jobs/123";
  expect(applicationTarget(greenhouse)?.formUrl).toBe(greenhouse);
  for (const bad of [url + "?next=other", url + "/apply", url + "#extra", url.replace("https:", "http:"),
    url.replace(".co/", ".co.invalid/"), url.replace("/fixture/", "/../"), greenhouse.replace("/jobs/", "/"),
    "https://unstop.com/jobs/test", "file:///test"]) expect(applicationTarget(bad)).toBeNull();
});

it("checks the employer against the exact board even on an official host", () => {
  const listing = { organization: "Hevo Data", applyUrl: "https://jobs.lever.co/hevodata/" + id, sourceTier: "official" } as const;
  expect(employerTarget(listing)?.company).toEqual("hevodata");
  expect(employerTarget({ ...listing, organization: "Meesho" })).toBeNull();
  expect(employerTarget({ ...listing, applyUrl: url })).toBeNull();
  expect(employerTarget({ ...listing, sourceTier: "aggregator" })).toBeNull();
});

it("requires a reviewed PDF and rejects oversized or renamed attachments and demo mail", async () => {
  const form = new FormData();
  form.set("consent", "yes");
  form.set("fullName", "Test Student");
  form.set("email", "test@school.invalid");
  for (const body of ["other", "%PDF-" + "x".repeat(2 * 1024 * 1024)]) {
    form.set("resume", new File([body], "file.pdf", { type: "application/pdf" }));
    expect(await applicationInput(form)).toBeNull();
  }
  form.set("resume", new File(["%PDF-1.4"], "file.pdf", { type: "application/pdf" }));
  expect((await applicationInput(form))?.fullName).toEqual("Test Student");
  form.set("email", "demo.student@school.invalid");
  expect(await applicationInput(form)).toBeNull();
});

it("scopes attempt history to a student and treats old in-flight requests as uncertain", async () => {
  expect(process.env.NODE_ENV).toBe("test");
  const row = { id, apply_url: url, title: "Engineer", organization: "Fixture", kind: "job", status: "verified", source_tier: "official" };
  const client = {
    from: (table: string) => ({
      select() { return this; }, eq() { return this; }, in() { return this; }, is() { return this; },
      maybeSingle() { return { data: table === "opportunities" ? row : null }; },
    }),
  } as unknown as SupabaseClient;
  const first = await applicationListing(client, id, "one");
  const second = await applicationListing(client, id, "two");
  expect(first?.key).not.toBe(second?.key);
  const key = first!.key;
  expect(beginApplication(key, 1000)).toBe(true);
  expect(attemptedUrls("one", [url]).has(url)).toBe(true);
  expect(attemptedUrls("two", [url]).size).toBe(0);
  expect(applicationStatus(key, 302000)).toBe("unknown");
  expect(beginApplication(key)).toBe(false);
  expect(resetApplication(key)).toBe("ready");
  expect(beginApplication(key)).toBe(true);
  finishApplication(key, "unavailable");
  expect(attemptedUrls("one", [url]).size).toBe(0);
});

it("only advances a saved job to applied, preserving other tracker states", async () => {
  const eq = vi.fn();
  eq.mockReturnValue({ eq });
  const upsert = vi.fn().mockResolvedValue({ error: null });
  const client = { from: () => ({ upsert, update: () => ({ eq }) }) } as unknown as SupabaseClient;
  expect(await trackApplication(client, "one", id)).toBe(true);
  expect(upsert).toHaveBeenCalledWith({ user_id: "one", opportunity_id: id, status: "applied" },
    expect.objectContaining({ ignoreDuplicates: true }));
  expect(eq.mock.calls).toEqual([["user_id", "one"], ["opportunity_id", id], ["status", "saved"]]);
});
