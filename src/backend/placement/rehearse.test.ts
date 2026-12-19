import { afterEach, expect, test, vi } from "vitest";
import { rehearseMeeting } from "./rehearse";

vi.mock("server-only", () => ({}));

const invite = "one-four-end/" + "a".repeat(32);
const student = { email: " Student@College.Example ", isActive: true, role: "student" } as const;

afterEach(() => vi.unstubAllEnvs());

test("a configured Rehearse room is available to active administrators and allowlisted students", () => {
  vi.stubEnv("REHEARSE_INVITE", invite);
  vi.stubEnv("REHEARSE_STUDENT_EMAILS", "another@college.example, student@college.example");
  const destination = `https://rehearse-student-interviews.vercel.app/#/meet/${invite}`;

  expect(rehearseMeeting(student)).toBe(destination);
  expect(rehearseMeeting({ ...student, role: "admin", email: "admin@college.example" })).toBe(destination);
  expect(rehearseMeeting({ ...student, role: "faculty" })).toBeNull();
  expect(rehearseMeeting({ ...student, email: "unlisted@college.example" })).toBeNull();
  expect(rehearseMeeting({ ...student, isActive: false })).toBeNull();
});

test("the destination rejects arbitrary URLs and does not grant students access by default", () => {
  vi.stubEnv("REHEARSE_INVITE", "https://another.example/#/meet/" + invite);
  vi.stubEnv("REHEARSE_STUDENT_EMAILS", "");
  expect(rehearseMeeting({ ...student, role: "admin" })).toBeNull();

  vi.stubEnv("REHEARSE_INVITE", invite);
  expect(rehearseMeeting(student)).toBeNull();
});
