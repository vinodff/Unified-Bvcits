import { describe, expect, it } from "vitest";
import { parsePreferences, preferencesFromForm } from "./preferences";

describe("opportunity preferences", () => {
  it("accepts only supported metadata and deduplicates tags without changing spelling", () => {
    expect(parsePreferences({
      role: "admin", skills: [" git ", "Git", null, {}], interests: "not a list",
      workModes: ["remote", "unrecognized"], preferredKinds: ["invalid", "job", "job"],
    })).toEqual({
      skills: ["git"], interests: [], preferredRoles: [], preferredLocations: [],
      workModes: ["remote"], preferredKinds: ["job"],
    });
  });

  it("saves a comma-separated draft, repeated choices and empty fields", () => {
    const form = new FormData();
    form.set("skills", "C++, SQL, Python, python");
    form.append("workModes", "hybrid");
    form.append("workModes", "onsite");
    expect(preferencesFromForm(form)).toMatchObject({
      skills: ["C++", "SQL", "Python"], workModes: ["onsite", "hybrid"], preferredKinds: [],
    });
    expect(preferencesFromForm(new FormData())).toEqual(parsePreferences(null));
  });

  it("rejects extra or oversized values rather than silently dropping them", () => {
    const form = new FormData();
    form.set("preferredRoles", "one,two,three,four,five,six");
    expect(() => preferencesFromForm(form)).toThrow(/up to 5/);
    form.set("preferredRoles", "x".repeat(49));
    expect(() => preferencesFromForm(form)).toThrow(/48/);
  });
});
