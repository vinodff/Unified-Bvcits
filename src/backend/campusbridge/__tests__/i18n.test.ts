// R5.1: every screen string exists in English, Telugu and Hindi with the same placeholders.

import { describe, expect, it } from "vitest";
import { DICTIONARIES, translate, UI_LANGS } from "@/shared/campusbridge/i18n";
import type { MessageKey } from "@/shared/campusbridge/i18n/en";

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("translations", () => {
  const keys = Object.keys(DICTIONARIES.en) as MessageKey[];

  it("has every key, non-empty, in all three languages", () => {
    for (const lang of UI_LANGS) {
      expect(Object.keys(DICTIONARIES[lang]).sort()).toEqual([...keys].sort());
      for (const k of keys) expect(DICTIONARIES[lang][k].trim().length, `${lang}:${k}`).toBeGreaterThan(0);
    }
  });

  it("keeps the same {placeholders} in every language", () => {
    for (const k of keys) {
      for (const lang of ["te", "hi"] as const) {
        expect(placeholders(DICTIONARIES[lang][k]), `${lang}:${k}`).toEqual(placeholders(DICTIONARIES.en[k]));
      }
    }
  });

  it("really is translated — Telugu and Hindi strings use their own scripts", () => {
    const te = keys.filter((k) => /[\u0C00-\u0C7F]/.test(DICTIONARIES.te[k])).length;
    const hi = keys.filter((k) => /[\u0900-\u097F]/.test(DICTIONARIES.hi[k])).length;
    expect(te / keys.length).toBeGreaterThan(0.85);
    expect(hi / keys.length).toBeGreaterThan(0.85);
  });

  it("interpolates variables", () => {
    expect(translate("en", "opp.daysLeft", { n: 3 })).toBe("3 days left");
    expect(translate("te", "opp.daysLeft", { n: 3 })).toBe("ఇంకా 3 రోజులు");
    expect(translate("hi", "err.rateLimited", { s: 30 })).toContain("30");
  });
});
