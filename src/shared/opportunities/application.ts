import { BOARDS } from "../../backend/opportunities/public-boards";
import type { OpportunityRecord } from "./types";

export interface ApplicationTarget {
  provider: "lever" | "greenhouse" | "ashby";
  url: string;
  formUrl: string;
  company: string;
  postingId: string;
}

export interface ApplicationInput {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  note: string;
  resume: Uint8Array;
}

export const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

// Only the three canonical hosted posting shapes imported from the employer
// feeds. Tracking links, custom domains and redirects stay manual.
export function applicationTarget(url: string): ApplicationTarget | null {
  const match = /^https:\/\/(jobs\.lever\.co|jobs\.ashbyhq\.com|job-boards\.greenhouse\.io)\/([\w-]+)\/(jobs\/)?([\da-fA-F-]+)$/.exec(url);
  if (!match) return null;
  const [, host, company, jobs, postingId] = match;
  if (host === "job-boards.greenhouse.io") {
    if (!jobs || !/^\d+$/.test(postingId)) return null;
    return { provider: "greenhouse", url, formUrl: url, company, postingId };
  }
  if (jobs || !uuid.test(postingId)) return null;
  const lever = host === "jobs.lever.co";
  return { provider: lever ? "lever" : "ashby", url, formUrl: url + (lever ? "/apply" : "/application"), company, postingId };
}

// A verified domain can host many employers. The reviewed organization must
// match the exact board already configured for that employer's discovery feed.
export function employerTarget(listing: Pick<OpportunityRecord, "sourceTier" | "organization" | "applyUrl">) {
  if (listing.sourceTier !== "official") return null;
  const target = applicationTarget(listing.applyUrl);
  if (!target) return null;
  return BOARDS.some(([provider, slug, employer]) =>
    target.provider === provider && target.company === slug && listing.organization === employer
  ) ? target : null;
}

export async function applicationInput(form: FormData): Promise<ApplicationInput | null> {
  const field = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value.trim() : "";
  };
  const fullName = field("fullName"), email = field("email"), phone = field("phone");
  const location = field("location"), note = field("note");
  const file = form.get("resume");
  if (field("consent") !== "yes" || !fullName || fullName.length > 120 ||
      /^(demo\b|your name$)/i.test(fullName) || email.length > 254 ||
      !/^[^\s@<>,;]+@[a-z\d.-]+\.[a-z]{2,}$/i.test(email) || /^demo[.+@_-]|@(?:[\w-]+\.)*example\.(?:com|net|org)$|\.test$/i.test(email) ||
      (phone && !/^[+\d() .-]{6,32}$/.test(phone)) || location.length > 160 || note.length > 2000 ||
      /[\r\n\0]/.test(fullName + email + phone + location) ||
      !(file instanceof File) || file.type !== "application/pdf" || file.size > 2 * 1024 * 1024) return null;
  const resume = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(resume.slice(0, 5)) !== "%PDF-") return null;
  return { fullName, email, phone, location, note, resume };
}
