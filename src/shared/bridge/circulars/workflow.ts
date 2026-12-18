/** The sandbox stores actions so an edit and its approval always refer to a specific text. */
export type Action =
  | { kind: "drafted"; actor: "staff"; subject: string; body: string }
  | { kind: "edited"; actor: "hod"; body: string }
  | { kind: "rejected" | "approved" | "published"; actor: "hod" }
  | { kind: "scheduled"; actor: "hod"; due: number }
  | { kind: "released"; actor: "scheduler" };

export type Entry = Action & { at: number };
export type Circular = {
  subject: string;
  body: string;
  stage: "review" | "rejected" | "approved" | "scheduled" | "published";
  due?: number;
  history: Entry[];
};

export const SUBJECT_MAX = 120;
export const BODY_MAX = 2400;

function validTime(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0 && value < 8.64e15;
}

function validText(value: string, limit: number): boolean {
  return typeof value === "string" && value.trim().length > 0 && value.length <= limit;
}

/** Local role simulation only. This module has no connection to institutional publishing. */
export function apply(current: Circular | undefined, event: Entry): Circular {
  const previousAt = current?.history.at(-1)?.at ?? 0;
  if (!validTime(event.at) || event.at < previousAt) throw new Error("Invalid event time");
  const history = [...(current?.history ?? []), event];
  if (event.kind === "drafted" && event.actor === "staff" && !current &&
      validText(event.subject, SUBJECT_MAX) && validText(event.body, BODY_MAX)) {
    return { subject: event.subject, body: event.body, stage: "review", history };
  }
  if (!current) throw new Error("A circular needs a staff request");
  if (event.actor === "hod") {
    if (event.kind === "edited" && ["review", "approved", "scheduled"].includes(current.stage) &&
        validText(event.body, BODY_MAX) && current.body !== event.body) {
      // A new version cancels any scheduled release and needs its own approval.
      return { subject: current.subject, body: event.body, stage: "review", history };
    }
    if (current.stage === "review" && (event.kind === "approved" || event.kind === "rejected")) {
      return { ...current, stage: event.kind, history };
    }
    if (current.stage === "approved") {
      if (event.kind === "published") return { ...current, stage: "published", history };
      if (event.kind === "scheduled" && validTime(event.due) && event.due > event.at) {
        return { ...current, stage: "scheduled", due: event.due, history };
      }
    }
  }
  if (event.kind === "released" && event.actor === "scheduler" && current.stage === "scheduled" &&
      current.due !== undefined && event.at >= current.due) {
    return { ...current, stage: "published", history };
  }
  throw new Error("Invalid circular transition");
}

/** Recheck persisted events before showing a notice or treating it as approved. */
export function readArchive(raw: string | null): Circular[] {
  if (!raw) return [];
  const archive: unknown = JSON.parse(raw);
  if (!Array.isArray(archive)) throw new Error("Invalid circular archive");
  return archive.map(history => {
    if (!Array.isArray(history) || !history.length) throw new Error("Missing history");
    let current = apply(undefined, history[0]);
    for (const entry of history.slice(1)) current = apply(current, entry);
    return current;
  });
}

/** Catch up on scheduled demo releases when the dashboard is reopened. */
export function releaseDue(items: Circular[], now: number): Circular[] {
  return items.map(item =>
    item.stage === "scheduled" && item.due !== undefined && now >= item.due
      ? apply(item, { kind: "released", actor: "scheduler", at: now })
      : item
  );
}
