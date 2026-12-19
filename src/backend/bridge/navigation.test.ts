import { describe, expect, it } from "vitest";
import { USER_ROLES, can } from "../../shared/auth/roles";
import { requiredCapability } from "../auth/route-guards";
import { canAttemptExam } from "../../shared/placement/attempt-access";
import { languages, type BridgeRole } from "../../shared/bridge/shared";
import { portalNavigation } from "./navigation";

describe("dashboard navigation", () => {
  for (const role of USER_ROLES) {
    const assignments: (BridgeRole | null)[] = role === "faculty" ? ["staff","hod"]
      : role === "student" || role === "admin" ? [role] : [null];
    for (const bridge of assignments) {
      it(`shows the right tools for ${role} / ${bridge ?? "standard"} in every language`, () => {
        for (const lang of languages) {
          const items = portalNavigation(role, bridge, lang);
          const hrefs = items.flatMap(item => "links" in item ? item.links.map(link => link.href) : [item.href]);
          expect(new Set(hrefs).size).toBe(hrefs.length);
          expect(hrefs).toEqual(expect.arrayContaining(["/dashboard", "/dashboard/announcements", "/dashboard/opportunities", "/campus-map", "/dashboard/profile"]));
          for (const href of hrefs) {
            const capability = requiredCapability(href);
            if (capability) expect(can(role, capability), href).toBe(true);
          }
          const has = (page: string) => hrefs.includes("/dashboard/" + page);
          expect(has("circulars")).toBe(!!bridge);
          expect(has("circulars/history")).toBe(!!bridge && bridge !== "student");
          expect(has("circulars/create")).toBe(bridge === "hod");
          expect(has("circulars/review")).toBe(bridge === "hod");
          expect(has("circulars/request")).toBe(bridge === "staff");
          expect(has("circulars/schedule")).toBe(bridge === "admin");
          for (const path of ["users","access","audit","channels","feedback"]) expect(has(path)).toBe(role === "admin");
          for (const path of ["attendance","results","fees","timetable","alerts","resume"]) expect(has(path)).toBe(role === "student");
          expect(hrefs.includes("/placement-portal/exams")).toBe(canAttemptExam(role));
          expect(hrefs.includes("/placement-portal/review")).toBe(can(role, "exams.review"));
          expect(hrefs.includes("/admin/marketing-studio")).toBe(can(role, "marketing.studio"));
        }
      });
    }
  }
});
