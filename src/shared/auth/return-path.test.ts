import { describe, expect, it } from "vitest";
import { authLink, safeNext } from "./return-path";
import { requiredCapability } from "../../backend/auth/route-guards";

describe("navigation after authentication", () => {
  it.each(["//invalid.example", "/\\invalid.example", "/..//invalid.example", "/%2Fhost",
    "/%5Chost", "/%0D%0Ahost", "/%C2%85host", "https://invalid.example", "/signup?next=/login", "/login", "/x/../login",
    "/api/assistant", "/_next/static", "/bad%zz", undefined, ["/dashboard", "/login"]])(
    "uses the dashboard for invalid or recursive destinations (%s)", value => {
      expect(safeNext(value)).toBe("/dashboard");
    },
  );

  it.each(["/campus-map?to=cse&from=gate", "/dashboard/opportunities?kind=job&sort=match",
    "/placement-portal/exams", "/dashboard/resume#feedback"])("retains %s", path => {
    for (const page of ["/login", "/signup"] as const) {
      const url = new URL(authLink(page, path, "student"), "http://localhost");
      expect(safeNext(url.searchParams.get("next"))).toBe(path);
      expect(url.searchParams.get("demo")).toBe("student");
    }
  });
  it("maps guarded links to the same capability as their page", () => {
    expect(requiredCapability("/dashboard/classes/123/results")).toBe("academics.record");
    expect(requiredCapability("/dashboard/opportunities/agent")).toBe("opportunities.moderate");
    expect(requiredCapability("/dashboard/opportunities")).toBeNull();
    expect(requiredCapability("/dashboard/feeds")).toBe("opportunities.moderate");
    expect(requiredCapability("/dashboard/certificates")).toBe("certificates.generate");
    expect(requiredCapability("/dashboard/academics")).toBe("academics.manage");
    expect(requiredCapability("/admin/results")).toBe("results.publish");
    expect(requiredCapability("/admin/marketing-studio")).toBe("marketing.compose");
    expect(requiredCapability("/admin/other")).toBe("marketing.studio");
  });
});
