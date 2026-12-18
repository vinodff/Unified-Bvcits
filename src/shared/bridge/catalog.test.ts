import { describe, expect, test } from "vitest";
import { agents, readCustomAgents, workspace } from "./catalog";

describe("agent dashboard", () => {
  test("guests cannot see private workspace actions", () => {
    for (const agent of agents) expect(workspace(agent, null, true)).toBeUndefined();
  });
  test("checks capabilities and service configuration before offering a link", () => {
    expect(workspace("assistant", "admin", false)).toBeUndefined();
    expect(workspace("exams", "faculty", false)).toBeUndefined();
    expect(workspace("opportunities", "admin", false)).toBe("/dashboard/opportunities");
    expect(workspace("opportunities", "admin", true)).toBe("/dashboard/opportunities/agent");
    expect(workspace("exams", "faculty", true)).toBe("/placement-portal/review");
    expect(workspace("blog", "management", true)).toBeUndefined();
    expect(workspace("resume", "student", false)).toBe("/dashboard/resume");
    expect(workspace("marketing", "student", true)).toBeUndefined();
  });
  test("restores valid agents and excludes unsupported, oversized and blank entries", () => {
    const valid = {id:"1", agent:"assistant", name:"Fee desk", preset:"MBA fees"};
    expect(readCustomAgents(null)).toEqual([]);
    expect(readCustomAgents(JSON.stringify([null, valid, {}, {...valid, name:"  "},
      {...valid, agent:"unknown"}, {...valid, preset:"a".repeat(401)}]))).toEqual([valid]);
    expect(() => readCustomAgents("{}")).toThrow();
  });
});
