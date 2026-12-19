import { afterEach, expect, it, vi } from "vitest";
import { issueToken, requireAdmin, verifyToken } from "./auth";
import { getSessionUser, type SessionUser } from "../auth/server";
import { isSupabaseAdminConfigured, isSupabaseConfigured } from "../supabase/client";

vi.mock("../auth/server", () => ({ getSessionUser: vi.fn() }));
vi.mock("../supabase/client", () => ({ isSupabaseConfigured: vi.fn(), isSupabaseAdminConfigured: vi.fn() }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

it("requires a signed-in Studio administrator even without a second PIN", async () => {
  vi.stubEnv("ADMIN_PIN", "");
  vi.mocked(isSupabaseConfigured).mockReturnValue(true);
  vi.mocked(getSessionUser).mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ role: "student" } as SessionUser)
    .mockResolvedValueOnce({ role: "admin", id: "admin-id" } as SessionUser);
  expect((await requireAdmin()).ok).toBe(false);
  expect((await requireAdmin()).ok).toBe(false);
  expect(await requireAdmin()).toEqual({ ok: true, dev: false });
});

it.each(["", "test-session-key"])("keeps the studio session valid across requests, with key %s", secret => {
  vi.stubEnv("ADMIN_SESSION_SECRET", secret);
  vi.useFakeTimers();
  const session = issueToken("fixture-only", "session-one");
  vi.advanceTimersByTime(800);
  expect(verifyToken(session, "fixture-only", "session-one")).toBe(true);
  expect(verifyToken(session, "fixture-only", "session-two")).toBe(false);
  expect(verifyToken(session, "changed", "session-one")).toBe(false);
  vi.advanceTimersByTime(12 * 3600 * 1000);
  expect(verifyToken(session, "fixture-only", "session-one")).toBe(false);
});


it("blocks standalone access when the persistent store is configured without portal auth", async () => {
  vi.mocked(isSupabaseConfigured).mockReturnValue(false);
  vi.mocked(isSupabaseAdminConfigured).mockReturnValue(true);
  vi.stubEnv("ADMIN_PIN", "fixture-pin");
  expect(await requireAdmin()).toEqual({ ok: false, dev: false });
});
