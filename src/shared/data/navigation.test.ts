import { expect, it } from "vitest";
import { primaryNav, footerColumns } from "@/shared/site";
import { legacySections, publishedHref, publishedLink } from "./legacy-index";
import { portals } from "./portals";
import { existsSync } from "node:fs";

it("keeps campus tools local and resolves published resources using their menu paths", () => {
  expect(publishedHref("/campus-map")).toBe("/campus-map");
  expect(publishedHref("/dashboard/circulars")).toBe("/dashboard/circulars");
  expect(publishedHref("/library-timings")).toBe("https://bvcits.edu.in/library/library-timings/");
  expect(publishedHref("/examinations/old-question-papers")).toBe("https://bvcits.edu.in/examinations/autonomous-exam-portal/old-question-papers/");
  expect(publishedHref("/not-a-section")).toBe("/not-a-section");
});

it("has a page for each local navigation link and a section for every portal anchor", () => {
  const links = [
    ...primaryNav.flatMap(item => [item, ...(item.columns ?? []).flatMap(col => col.links)]),
    ...footerColumns.flatMap(col => col.links),
    ...legacySections.flatMap(section => section.links.map(publishedLink)),
    ...portals.flatMap(portal => [...portal.actions, ...portal.groups.flatMap(group => group.links)]),
  ];
  for (const { href } of links) {
    if (!href.startsWith("/")) {
      expect(href).toMatch(/^(https?:|mailto:|tel:)/);
      continue;
    }
    const [path, anchor] = href.split("#");
    const portal = portals.find(item => "/" + item.slug === path);
    if (portal && anchor) expect(portal.groups.some(g => g.id === anchor), href).toBe(true);
    if (path === "/others" && anchor) expect(legacySections.some(s => s.id === anchor), href).toBe(true);
    if (path.startsWith("/departments/")) continue;
    expect(existsSync("src/app" + path.split("?")[0] + "/page.tsx"), href).toBe(true);
  }
});
