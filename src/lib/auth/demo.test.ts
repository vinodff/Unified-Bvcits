import { afterEach, describe, expect, it, vi } from "vitest";
import { getLoginDemo } from "./demo";

afterEach(() => vi.unstubAllEnvs());

describe("demo credentials on the sign-in page", () => {
  it("shows local links without filling the hosted form", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_DEMO_LOGINS", "0");
    vi.stubEnv("LOCAL_DEMO_PORT", "3001");
    const demo = getLoginDemo("admin");
    expect(demo?.localLoginUrl).toBe("http://localhost:3001/login");
    expect(demo?.accounts).toHaveLength(5);
    expect(demo?.selected).toBeUndefined();
  });

  it("never enables local links in production or with an invalid port", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_DEMO_LOGINS", "0");
    vi.stubEnv("LOCAL_DEMO_PORT", "3001");
    expect(getLoginDemo("student")).toBeNull();
    vi.stubEnv("NODE_ENV", "development");
    for (const port of [undefined, "", "0", "65536", "3001@example.org"]) {
      vi.stubEnv("LOCAL_DEMO_PORT", port);
      expect(getLoginDemo()).toBeNull();
    }
  });

  it("only prefills a recognized role on the demo instance", () => {
    vi.stubEnv("NEXT_PUBLIC_DEMO_LOGINS", "1");
    vi.stubEnv("LOCAL_DEMO_PORT", "3001");
    const demo = getLoginDemo("student");
    expect(demo?.localLoginUrl).toBeNull();
    expect(demo?.selected?.email).toBe("demo.student@example.com");
    expect(getLoginDemo("hod")?.selected?.email).toBe("demo.hod@example.com");
    expect(getLoginDemo(["student", "admin"])?.selected).toBeUndefined();
    expect(getLoginDemo("unknown")?.selected).toBeUndefined();
  });
});
