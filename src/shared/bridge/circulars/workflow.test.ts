import { describe, expect, it } from "vitest";
import { apply, readArchive, releaseDue, type Entry } from "./workflow";

const draft: Entry = { kind: "drafted", actor: "staff", at: 100, subject: "Mock interviews", body: "Room 1" };
const approved: Entry = { kind: "approved", actor: "hod", at: 110 };
const schedule: Entry = { kind: "scheduled", actor: "hod", at: 120, due: 150 };
const publish: Entry = { kind: "published", actor: "hod", at: 130 };
const review = apply(undefined, draft);
const ready = apply(review, approved);
const pending = apply(ready, schedule);

describe("local circular workflow", () => {
  it("retains staff and HOD versions and their audit history after reopening", () => {
    const edit: Entry = { kind: "edited", actor: "hod", at: 105, body: "Room 2" };
    const final = apply(apply(apply(review, edit), approved), publish);
    const [reopened] = readArchive(JSON.stringify([final.history]));
    expect(reopened).toEqual({ subject: draft.subject, body: "Room 2", stage: "published",
      history: [draft, edit, approved, publish] });
    expect(review.body).toBe("Room 1");
  });

  it("requires approval and rejects attempts to release an unreviewed notice", () => {
    expect(() => apply(review, publish)).toThrow();
    expect(() => apply(review, schedule)).toThrow();
    const rejected = apply(review, { kind: "rejected", actor: "hod", at: 101 });
    expect(() => apply(rejected, approved)).toThrow();
    expect(() => apply(rejected, publish)).toThrow();
  });

  it("invalidates approval and cancels release when the HOD edits a scheduled version", () => {
    const changed = apply(pending, { actor: "hod", kind: "edited", at: 125, body: "Room 2" });
    expect(releaseDue([changed], 200)[0]).toMatchObject({ stage: "review", body: "Room 2" });
    expect(() => apply(changed, publish)).toThrow();
    expect(apply(apply(changed, { ...approved, at: 128 }), publish).stage).toBe("published");
  });

  it("releases only once on or after the scheduled time, also when reopened late", () => {
    expect(releaseDue([pending], 149)[0]).toBe(pending);
    expect(releaseDue([pending], 150)[0].stage).toBe("published");
    const [released] = releaseDue(readArchive(JSON.stringify([pending.history])), 175);
    expect(released.history.at(-1)).toEqual({ actor: "scheduler", kind: "released", at: 175 });
    expect(releaseDue([released], 200)[0]).toBe(released);
    expect(() => apply(released, publish)).toThrow();
  });

  it("rejects stale times, invalid schedules and premature publication", () => {
    expect(() => apply(ready, { ...schedule, due: 119 })).toThrow();
    expect(() => apply(ready, { ...schedule, due: Number.NaN })).toThrow();
    expect(() => apply(ready, { ...publish, at: 99 })).toThrow();
    expect(() => apply(pending, { kind: "released", actor: "scheduler", at: 149 })).toThrow();
    expect(() => apply(pending, publish)).toThrow();
  });

  it("checks archived actions, including their role and text, before restoring", () => {
    expect(readArchive(null)).toEqual([]);
    for (const invalid of [
      {}, [[]], [[approved]], [[draft, { ...approved, actor: "staff" }]],
      [[{ ...draft, body: " " }]], [[{ ...draft, subject: "x".repeat(121) }]],
      [[draft, { kind: "edited", actor: "hod", at: 108, body: "x".repeat(2401) }]],
    ]) {
      expect(() => readArchive(JSON.stringify(invalid))).toThrow();
    }
  });
});
