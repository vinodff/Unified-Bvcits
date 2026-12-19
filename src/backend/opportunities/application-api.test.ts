import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/opportunities/apply/route";
import { POST as autofill } from "@/app/api/opportunities/autofill/route";
import { jsPDF } from "jspdf";
import { getSessionUser, type SessionUser } from "../auth/server";
import { bridgeDb } from "../bridge/db";
import { applicationListing, applicationStatus, localDesktop, trackApplication } from "./application-server";
import { runApplication } from "./apply-browser";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../auth/server", () => ({ getSessionUser: vi.fn(), createClient: async () => ({}) }));
vi.mock("./apply-browser", () => ({ runApplication: vi.fn() }));
vi.mock("./application-server", async original => ({
  ...await original<typeof import("./application-server")>(),
  applicationListing: vi.fn(), localDesktop: vi.fn(), trackApplication: vi.fn(),
}));

const student: SessionUser = {
  id: "student", role: "student", fullName: "Test Student", email: "student@university.invalid",
  isActive: true, department: "CSE", emailAlerts: false, rollNumber: null, employeeId: null, organization: null,
};
const opportunity = {
  id: "11111111-1111-1111-1111-111111111111", title: "Engineer", organization: "Hevo Data",
  applyUrl: "https://jobs.lever.co/hevodata/22222222-2222-2222-2222-222222222222",
  kind: "job", status: "verified", sourceTier: "official", skills: [], signals: [], deadline: null,
  discoveredAt: "2026-01-01", lastCheckedAt: null, corroborations: 1,
} as const;
const listing = { opportunity, tracked: false, key: "student-and-listing" };
const origin = "http://localhost:3011";

beforeEach(() => {
  expect(process.env.NODE_ENV).toBe("test");
  expect(bridgeDb().prepare("PRAGMA database_list").get()?.file).toBe("");
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Unexpected network request")));
  vi.mocked(getSessionUser).mockResolvedValue(student);
  vi.mocked(applicationListing).mockResolvedValue(listing);
  vi.mocked(localDesktop).mockReturnValue(true);
  vi.mocked(trackApplication).mockResolvedValue(true);
  vi.mocked(runApplication).mockResolvedValue("submitted");
  applicationStatus(listing.key); // Initialize the real in-memory lock table.
  bridgeDb().exec("DELETE FROM bridge_applications; DELETE FROM bridge_limits;");
});

afterEach(() => { vi.resetAllMocks(); vi.unstubAllGlobals(); });

function pdf(lines: string[]) {
  const document = new jsPDF();
  if (lines.length) document.text(lines, 10, 20);
  return new File([document.output("arraybuffer")], "resume.pdf", { type: "application/pdf" });
}

async function readResume(file: File, key = listing.key, from = origin) {
  const data = new FormData();
  data.set("id", opportunity.id);
  data.set("reviewKey", key);
  data.set("resume", file);
  const request = new Request(origin + "/api/opportunities/autofill", {
    method: "POST", body: data, headers: { host: "localhost:3011", origin: from, "sec-fetch-site": "same-origin" },
  });
  request.headers.set("content-length", String((await request.clone().arrayBuffer()).byteLength));
  return autofill(request);
}

it("extracts contact details and a role-specific note without applying or saving anything", async () => {
  const response = await readResume(pdf(["Anita Example", "Test City, India | +91 90000 00001 | anita@college.edu.in"]));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  const { contact, note } = await response.json();
  expect(contact).toEqual({
    fullName: "Anita Example", email: "anita@college.edu.in", phone: "+91 90000 00001", location: "Test City, India",
  });
  expect(note).toContain(opportunity.title);
  expect(note).toContain("Anita Example");
  expect(applicationStatus(listing.key)).toBe("ready");
  expect(runApplication).not.toHaveBeenCalled();
  expect(trackApplication).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});

it("keeps missing fields empty for partial résumés and scans", async () => {
  const partial = await readResume(pdf(["Anita Example", "EDUCATION", "Test University 2022 - 2026"]));
  expect((await partial.json()).contact).toMatchObject({ fullName: "Anita Example", email: "", phone: "" });
  const scan = await readResume(pdf([]));
  expect(scan.status).toBe(422);
  expect((await scan.json()).contact).toEqual({ fullName: "", phone: "", email: "", location: "" });
  expect(runApplication).not.toHaveBeenCalled();
});

it("rejects invalid attachments, stale listings, other origins and non-students before autofill", async () => {
  const file = pdf(["Anita Example"]);
  expect((await readResume(file, listing.key, "https://other.invalid")).status).toBe(403);
  expect(getSessionUser).not.toHaveBeenCalled();
  vi.mocked(getSessionUser).mockResolvedValueOnce(null);
  expect((await readResume(file)).status).toBe(403);
  expect((await readResume(new File(["text"], "resume.pdf", { type: "application/pdf" }))).status).toBe(400);
  expect((await readResume(file, "expired")).status).toBe(409);
  expect(runApplication).not.toHaveBeenCalled();
  expect(trackApplication).not.toHaveBeenCalled();
});

async function post(overrides: Record<string, string> = {}, from = origin) {
  const data = new FormData();
  const fields = {
    id: opportunity.id, url: opportunity.applyUrl, title: opportunity.title,
    organization: opportunity.organization, reviewKey: listing.key, action: "apply", ...overrides,
  };
  if (fields.action === "apply") {
    data.set("fullName", "Test Student");
    data.set("email", student.email);
    data.set("consent", "yes");
    data.set("resume", new File(["%PDF-1.4\nsynthetic"], "resume.pdf", { type: "application/pdf" }));
  }
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  const request = new Request(origin + "/api/opportunities/apply", {
    method: "POST", body: data, headers: { host: "localhost:3011", origin: from, "sec-fetch-site": "same-origin" },
  });
  request.headers.set("content-length", String((await request.clone().arrayBuffer()).byteLength));
  const response = await POST(request);
  return { http: response.status, ...await response.json() };
}

it("rejects a different origin or role before loading student or employer data", async () => {
  expect(await post({}, "https://other.invalid")).toMatchObject({ http: 403 });
  expect(getSessionUser).not.toHaveBeenCalled();
  vi.mocked(getSessionUser).mockResolvedValueOnce({ ...student, role: "admin" });
  expect(await post()).toMatchObject({ http: 403 });
  expect(applicationListing).not.toHaveBeenCalled();
  expect(runApplication).not.toHaveBeenCalled();
});

it("binds approval to the reviewed student and listing, and rejects demo or missing details", async () => {
  for (const [field, value] of Object.entries({ consent: "", email: "demo@example.com", resume: "" })) {
    expect(await post({ [field]: value })).toMatchObject({ http: 400, status: "invalid" });
  }
  for (const [field, value] of Object.entries({ reviewKey: "other-student", url: "https://other.invalid", title: "Changed" })) {
    expect(await post({ [field]: value })).toMatchObject({ http: 409, status: "stale" });
  }
  vi.mocked(applicationListing).mockResolvedValueOnce(null);
  expect(await post()).toMatchObject({ http: 409, status: "stale" });
  expect(runApplication).not.toHaveBeenCalled();
  expect(applicationStatus(listing.key)).toBe("ready");
});

it("prevents browser launch on a remote server and for previously tracked applications", async () => {
  vi.mocked(localDesktop).mockReturnValueOnce(false);
  expect(await post()).toMatchObject({ status: "unavailable" });
  vi.mocked(applicationListing).mockResolvedValueOnce({ ...listing, tracked: true });
  expect(await post()).toMatchObject({ status: "submitted", tracked: true });
  expect(runApplication).not.toHaveBeenCalled();
  expect(trackApplication).not.toHaveBeenCalled();
});

it("locks concurrent requests and prevents resubmission after a confirmed receipt", async () => {
  let finish!: () => void;
  vi.mocked(runApplication).mockImplementationOnce(() => new Promise(resolve => {
    finish = () => resolve("submitted");
  }));
  const first = post();
  await vi.waitFor(() => expect(runApplication).toHaveBeenCalledTimes(1));
  expect(await post()).toMatchObject({ http: 409, status: "busy" });
  expect(await post({ action: "confirm" })).toMatchObject({ status: "busy" });
  expect(await post({ action: "reset" })).toMatchObject({ status: "busy" });
  expect(trackApplication).not.toHaveBeenCalled();
  finish();
  expect(await first).toMatchObject({ status: "submitted", tracked: true });
  expect(trackApplication).toHaveBeenCalledWith(expect.anything(), student.id, opportunity.id);
  expect(await post({ action: "reset" })).toMatchObject({ status: "submitted" });
  expect(await post()).toMatchObject({ status: "submitted" });
  expect(runApplication).toHaveBeenCalledTimes(1);
});

it.each(["manual", "unknown"] as const)("keeps a %s result pending until the student confirms", async status => {
  vi.mocked(runApplication).mockResolvedValueOnce(status);
  expect(await post()).toMatchObject({ status });
  expect(await post()).toMatchObject({ status });
  expect(trackApplication).not.toHaveBeenCalled();
  expect(await post({ action: "confirm" })).toMatchObject({ status: "submitted", tracked: true });
  expect(runApplication).toHaveBeenCalledTimes(1);
});

it("keeps a lost response locked until an explicit reset", async () => {
  vi.mocked(runApplication).mockRejectedValueOnce(new Error("Lost connection"));
  expect(await post()).toMatchObject({ status: "unknown" });
  expect(await post()).toMatchObject({ status: "unknown" });
  expect(await post({ action: "reset" })).toMatchObject({ status: "ready" });
  expect(runApplication).toHaveBeenCalledTimes(1);
  expect(trackApplication).not.toHaveBeenCalled();
});

it("retries a failed tracker write without reapplying to the employer", async () => {
  vi.mocked(trackApplication).mockRejectedValueOnce(new Error("Tracker offline"));
  expect(await post()).toMatchObject({ status: "submitted", tracked: false });
  expect(applicationStatus(listing.key)).toBe("submitted");
  expect(await post({ action: "confirm" })).toMatchObject({ status: "submitted", tracked: true });
  expect(trackApplication).toHaveBeenCalledTimes(2);
  expect(runApplication).toHaveBeenCalledTimes(1);
});
