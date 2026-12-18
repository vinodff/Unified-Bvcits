import { afterEach, describe, expect, it, vi } from "vitest";
import { issueToken, verifyToken, requireAdmin } from "./auth";

const campus = vi.hoisted(() => ({
  isSupabaseConfigured: vi.fn(),
  isSupabaseAdminConfigured: vi.fn(),
  getSessionUser: vi.fn(),
}));
vi.mock("@/backend/auth/server", () => campus);
vi.mock("@/backend/supabase/client", () => campus);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe("studio sessions", () => {
  it("requires a campus administrator when Supabase is connected, including without an extra PIN", async () => {
    vi.stubEnv("ADMIN_PIN", "");
    campus.isSupabaseConfigured.mockReturnValue(true);
    for (const user of [null, {role:"student"}, {role:"management"}]) {
      campus.getSessionUser.mockResolvedValue(user);
      expect((await requireAdmin()).ok).toBe(false);
    }
    campus.getSessionUser.mockResolvedValue({role:"admin"});
    expect((await requireAdmin()).ok).toBe(true);
  });

  it("keeps unauthenticated local studio access out of production", async () => {
    vi.stubEnv("ADMIN_PIN", "");
    campus.isSupabaseConfigured.mockReturnValue(false);
    vi.stubEnv("NODE_ENV", "development");
    expect((await requireAdmin()).ok).toBe(true);
    vi.stubEnv("NODE_ENV", "production");
    expect((await requireAdmin()).ok).toBe(false);
  });

  it("rejects service-only configuration even in development", async () => {
    vi.stubEnv("NODE_ENV", "development");
    campus.isSupabaseConfigured.mockReturnValue(false);
    campus.isSupabaseAdminConfigured.mockReturnValue(true);
    expect((await requireAdmin()).ok).toBe(false);
  });

  it("rejects changed, unsigned or expired sessions and never puts the PIN in the payload", () => {
    vi.useFakeTimers();
    const token = issueToken("sample");
    expect(token.split(".")[0]).toBe(String(Date.now()));
    expect(verifyToken(token,"sample")).toBe(true);
    expect(verifyToken(token,"changed")).toBe(false);
    expect(verifyToken(token + ".extra","sample")).toBe(false);
    expect(verifyToken("","sample")).toBe(false);
    vi.advanceTimersByTime(43_200_001);
    expect(verifyToken(token,"sample")).toBe(false);
  });
});
