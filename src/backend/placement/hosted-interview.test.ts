import { afterEach, expect, test, vi } from "vitest";
import { canUseHostedInterview, hostedInterviewInvite, interviewServiceTarget, interviewSessionId } from "./hosted-interview";

vi.mock("server-only", () => ({}));

const invite = `abc-defg-hij/${"A".repeat(32)}`;

afterEach(() => vi.unstubAllEnvs());

test("only active admins and approved students can access the hosted interview", () => {
  vi.stubEnv("REHEARSE_STUDENT_EMAILS", "approved@example.edu");
  expect(canUseHostedInterview({ role: "student", isActive: true, email: "Approved@example.edu" })).toBe(true);
  expect(canUseHostedInterview({ role: "student", isActive: true, email: "other@example.edu" })).toBe(false);
  expect(canUseHostedInterview({ role: "admin", isActive: false, email: "admin@example.edu" })).toBe(false);
  vi.stubEnv("REHEARSE_INVITE", "https://other.example/#/meet/" + invite);
  expect(hostedInterviewInvite()).toBeNull();
});

test("the relay allows original endpoints and ranges of assets without accepting arbitrary targets", () => {
  const params = new URLSearchParams("partial=1&cartesia=1&url=https://other.example");
  const service = interviewServiceTarget(["service", "transcribe"], "POST", params, invite);
  expect(service?.url.href).toBe("https://rehearse-student-interviews.vercel.app/api/transcribe?cartesia=1&partial=1");
  expect(service?.maxBytes).toBe(161_024);
  expect(interviewServiceTarget(["media", "listening", "nod-1.mp4"], "GET", params, invite)?.media).toBe(true);
  expect(interviewServiceTarget(["media", "..", "options"], "GET", params, invite)).toBeNull();
  expect(interviewServiceTarget(["service", "speech"], "GET", params, invite)).toBeNull();
});

test("a new browser session does not reset an account's upstream rate limits", () => {
  expect(interviewSessionId("first", "invalid")).toBeNull();
  expect(interviewSessionId("first", "a".repeat(32))).toBe(interviewSessionId("first", "b".repeat(32)));
  expect(interviewSessionId("second", "a".repeat(32))).not.toBe(interviewSessionId("first", "a".repeat(32)));
});
