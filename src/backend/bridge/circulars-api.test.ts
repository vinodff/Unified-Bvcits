import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/bridge/circulars/route";
import { POST as askAssistant } from "@/app/api/assistant/route";
import { NextRequest } from "next/server";
import { getSessionUser, type SessionUser } from "../auth/server";
import { bridgeDb } from "./db";

vi.mock("server-only", () => ({}));
vi.mock("../auth/server", () => ({ getSessionUser: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

const url = "http://localhost:3011/api/bridge/circulars";
const student: SessionUser = {
  id: "student", role: "student", fullName: "Student", email: "student@example.com",
  isActive: true, department: "CSE", campusDepartment: "CSE", emailAlerts: false,
  rollNumber: null, employeeId: null, organization: null,
};
const staff: SessionUser = { ...student, id: "staff", role: "faculty", campusAssignment: "staff" };
const hod: SessionUser = { ...staff, id: "hod", campusAssignment: "hod" };
const admin: SessionUser = { ...student, id: "admin", role: "admin", campusDepartment: null };

beforeEach(() => {
  vi.stubEnv("BRIDGE_OLLAMA_MODEL", "");
  vi.stubEnv("BRIDGE_DRAFT_PROVIDER", "");
  vi.stubEnv("CAMPUS_TELEGRAM_MODE", "sandbox");
  vi.stubEnv("CAMPUS_EMAIL_MODE", "sandbox");
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Unexpected network request")));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

function read(user: SessionUser | null, query = "") {
  vi.mocked(getSessionUser).mockResolvedValueOnce(user);
  return GET(new Request(url + query));
}

async function data(user: SessionUser, query = ""): Promise<unknown> {
  const response = await read(user, query);
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  return response.json();
}

function post(user: SessionUser, body: Record<string, unknown>) {
  vi.mocked(getSessionUser).mockResolvedValueOnce(user);
  return POST(new Request(url, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  }));
}

async function write(user: SessionUser, body: Record<string, unknown>) {
  const response = await post(user, body);
  expect(response.status).toBe(200);
  return await response.json() as { id: string; version: number };
}

it("moves a request from HOD review to admin publication, then the student feed", async () => {
  const title = "CSE workshop";
  const beforeReview = await data(hod, "?view=changes");
  const beforePublication = await data(student, "?view=changes");
  const { id, version } = await write(staff, { action: "request", title, details: "Bring a laptop to the workshop in Hall 2." });
  expect(await data(hod, "?view=changes")).not.toEqual(beforeReview);
  expect(await data(hod, "?view=review")).toMatchObject({ circulars: [{ id, stage: "pending" }] });
  expect(await data({ ...hod, campusDepartment: "ECE" }, "?view=review")).toEqual({ circulars: [] });
  expect(await data(admin, "?view=schedule")).toEqual({ circulars: [] });
  for (const denied of [staff, { ...hod, id: "ece-hod", campusDepartment: "ECE" }, { ...hod, id: staff.id }]) {
    expect((await post(denied, { action: "approve", id, version })).status).toBe(403);
  }
  expect(bridgeDb().prepare(
    "SELECT actor_id FROM bridge_audit WHERE action='access.denied' AND target='/api/bridge/circulars' AND detail='circular.approve' ORDER BY id",
  ).all()).toEqual([{ actor_id: staff.id }, { actor_id: "ece-hod" }, { actor_id: staff.id }]);
  const approved = await write(hod, { action: "approve", id, version });
  expect(await data(hod, "?view=review")).toEqual({ circulars: [] });
  expect(await data(staff, "?view=history")).toMatchObject({ circulars: [{ id, stage: "approved" }] });
  expect(await data(admin, "?view=schedule")).toMatchObject({ circulars: [{ id, stage: "approved" }] });
  expect(await data(student)).toEqual({ circulars: [] });
  expect(await data(student, "?view=changes")).toEqual(beforePublication);
  await write(admin, { action: "publish", id, version: approved.version });
  expect(await data(student, "?view=changes")).not.toEqual(beforePublication);
  expect(await data(admin, "?view=schedule")).toEqual({ circulars: [] });
  expect(await data(student)).toMatchObject({ circulars: [{ id, title }] });
  for (const viewer of [student, { ...student, campusDepartment: "ECE" }, null]) {
    vi.mocked(getSessionUser).mockResolvedValueOnce(viewer);
    const reply = await askAssistant(new NextRequest("http://localhost:3011/api/assistant", {
      method: "POST",
      body: JSON.stringify({ query: "What is the latest published circular?" }),
    }));
    expect(reply.headers.get("Cache-Control")).toBe("private, no-store");
    const answer = await reply.json();
    if (viewer === student) {
      expect(answer.replyEnglish).toContain(title);
      expect(answer.citations[0].url).toBe("/dashboard/circulars#" + id);
    } else {
      expect(answer.replyEnglish).not.toContain(title);
      expect(answer.citations[0].url).toBe("/dashboard/circulars");
    }
  }
  expect(await data(student, "?view=published")).toEqual(await data(student));
  expect(await data(hod, "?id=" + id)).toMatchObject({
    history: [{ stage: "published" }, { stage: "approved" }, { stage: "pending" }],
  });
  expect(fetch).not.toHaveBeenCalled();
});

it("returns only a change marker and rejects unauthorized queues and unknown views", async () => {
  expect((await read(null, "?view=changes")).status).toBe(401);
  expect(await data(student, "?view=changes")).toEqual({ revision: expect.any(String) });
  for (const user of [student, staff, admin]) {
    expect((await read(user, "?view=review")).status).toBe(403);
  }
  for (const user of [student, staff, hod]) {
    expect((await read(user, "?view=schedule")).status).toBe(403);
  }
  expect((await read(student, "?view=history")).status).toBe(403);
  expect((await read(student, "?id=invalid")).status).toBe(403);
  expect((await read(admin, "?view=unrecognized")).status).toBe(400);
});

it("sends HOD-authored copy straight to the admin queue without generating a draft or publishing", async () => {
  const head = { ...hod, campusDepartment: "ECE" };
  const reader = { ...student, campusDepartment: "ECE" };
  const title = "Department seminar";
  const body = "The seminar starts at 2 pm in the ECE block.";
  const input = { action: "create", title, body };
  for (const user of [student, staff, admin, { ...head, campusDepartment: null }]) {
    expect((await post(user, input)).status).toBe(403);
  }
  const beforePublication = await data(reader, "?view=changes");
  const beforeCreation = await data(admin, "?view=changes");
  const { id, version } = await write(head, input);
  expect(await data(admin, "?view=changes")).not.toEqual(beforeCreation);
  expect(await data(head, "?view=review")).toEqual({ circulars: [] });
  expect(await data(head, "?view=history")).toMatchObject({
    circulars: [{ id, action: "create", stage: "approved" }],
  });
  expect(await data(admin, "?view=schedule")).toMatchObject({
    circulars: [{ id, stage: "approved", department: "ECE", title, body }],
  });
  expect(await data(reader, "?view=changes")).toEqual(beforePublication);
  expect(await data(reader)).toEqual({ circulars: [] });
  await write(admin, { action: "publish", id, version });
  expect(await data(reader)).toMatchObject({ circulars: [{ id, title, body }] });
  expect(await data(admin, "?view=schedule")).toEqual({ circulars: [] });
  expect(fetch).not.toHaveBeenCalled();
});
