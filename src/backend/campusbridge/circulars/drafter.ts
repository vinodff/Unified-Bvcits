// Circular drafting agent (R1.1: AI draft in the college format within 30 s).
//
// Two paths, one guarantee:
//   1. A model (Gemini → Groq) writes the subject and body from the request.
//      Its output is VALIDATED: every date, time and venue the staff member gave
//      must appear verbatim, and placeholders like "[Name]" are rejected.
//   2. If no key is configured, the model is slow, or validation fails, a
//      deterministic template writes the draft instead.
// Either way the draft exists well inside 30 s, and `source` + `ms` are stored
// so the HOD (and the mentor) can see which path produced it and how fast.

import { generate, parseJsonObject } from "../llm";
import { departmentName, formatDateIN, formatTime12 } from "@/shared/campusbridge/circulars/format";

export const CIRCULAR_CATEGORIES = ["event", "exam", "holiday", "meeting", "fee", "general"] as const;
export type CircularCategory = (typeof CIRCULAR_CATEGORIES)[number];

export interface DraftRequest {
  category: CircularCategory;
  /** What the circular is about, e.g. "Guest lecture on Generative AI". */
  topic: string;
  /** Free-text facts the staff member wants included. */
  details: string;
  /** YYYY-MM-DD */
  eventDate?: string | null;
  /** HH:MM (24h) */
  eventTime?: string | null;
  venue?: string | null;
  audience: "students" | "staff" | "all";
  department: string;
}

export interface Draft {
  subject: string;
  body: string;
  source: string;
  ms: number;
}

/** Total budget. The spec allows 30 s; we keep a safety margin. */
export const DRAFT_BUDGET_MS = 25_000;
const MODEL_BUDGET_MS = 20_000;

function audienceWords(audience: DraftRequest["audience"]): string {
  return audience === "staff" ? "all faculty and staff members" : audience === "all" ? "all students and staff members" : "all students";
}

function deptPhrase(department: string): string {
  return department === "ALL" ? "of the college" : `of the Department of ${departmentName(department)}`;
}

function whenWhere(req: DraftRequest): string {
  const parts: string[] = [];
  if (req.eventDate) parts.push(`on ${formatDateIN(req.eventDate)}`);
  if (req.eventTime) parts.push(`at ${formatTime12(req.eventTime)}`);
  if (req.venue) parts.push(`in ${req.venue.trim()}`);
  return parts.join(" ");
}

function sentence(s: string): string {
  const t = s.trim();
  if (!t) return "";
  return /[.!?]$/.test(t) ? t : `${t}.`;
}

/** "Guest Lecture on AI" → "a Guest Lecture on AI"; leaves "the …"/"a …" alone. */
function withArticle(topic: string): string {
  if (/^(a|an|the)\s/i.test(topic)) return topic;
  return `${/^[aeiou]/i.test(topic) ? "an" : "a"} ${topic}`;
}

function withThe(topic: string): string {
  return /^(a|an|the)\s/i.test(topic) ? topic : `the ${topic}`;
}

/** The deterministic college-format draft. Always succeeds, in microseconds. */
export function templateDraft(req: DraftRequest): { subject: string; body: string } {
  const topic = req.topic.trim();
  const ww = whenWhere(req);
  const who = audienceWords(req.audience);
  const dept = deptPhrase(req.department);
  const details = sentence(req.details);

  let subject: string;
  let opening: string;
  let closing: string;

  switch (req.category) {
    case "event":
      subject = `${topic} – Reg.`;
      opening = `This is to inform ${who} ${dept} that ${withArticle(topic)} will be conducted${ww ? ` ${ww}` : ""}.`;
      closing = `All concerned are requested to participate and make the event a grand success.`;
      break;
    case "exam":
      subject = `${topic} – Schedule – Reg.`;
      opening = `This is to inform ${who} ${dept} that ${withThe(topic)} ${/s$/i.test(topic) ? "are" : "is"} scheduled${ww ? ` ${ww}` : ""}.`;
      closing = `Students must carry their college ID card and report to the examination hall at least 15 minutes before the scheduled time.`;
      break;
    case "holiday":
      subject = `Declaration of Holiday – ${topic} – Reg.`;
      opening = `This is to inform ${who} ${dept} that the college will remain closed${req.eventDate ? ` on ${formatDateIN(req.eventDate)}` : ""} on account of ${topic}.`;
      closing = `Regular classes will resume on the next working day as per the timetable.`;
      break;
    case "meeting":
      subject = /meeting/i.test(topic) ? `${topic} – Reg.` : `${topic} – Meeting – Reg.`;
      opening = /meeting/i.test(topic)
        ? `This is to inform ${who} ${dept} that ${withThe(topic)} will be held${ww ? ` ${ww}` : ""}.`
        : `This is to inform ${who} ${dept} that a meeting on ${topic} will be held${ww ? ` ${ww}` : ""}.`;
      closing = `All concerned are requested to attend without fail.`;
      break;
    case "fee":
      subject = `${topic} – Reg.`;
      opening = `This is to inform ${who} ${dept} regarding ${topic}${req.eventDate ? `, with the due date of ${formatDateIN(req.eventDate)}` : ""}.`;
      closing = `For any clarification, please contact the Accounts Section during office hours.`;
      break;
    default:
      subject = `${topic} – Reg.`;
      opening = `This is to inform ${who} ${dept} regarding ${topic}${ww ? ` ${ww}` : ""}.`;
      closing = `All concerned are requested to take note and act accordingly.`;
  }

  const body = [opening, details, closing].filter(Boolean).join("\n\n");
  return { subject, body };
}

const SYSTEM_PROMPT = [
  "You draft official circulars for BVC Institute of Technology & Science (BVCITS), Amalapuram, Andhra Pradesh.",
  "Write in formal Indian college-administration English, like a real notice-board circular.",
  "Return ONLY a JSON object: {\"subject\": string, \"body\": string}.",
  "subject: one line, under 120 characters, ending with ' – Reg.'",
  "body: 2 to 4 short paragraphs separated by a blank line. Start with 'This is to inform'.",
  "Do NOT include the letterhead, reference number, date line, 'CIRCULAR' heading, signature or 'To:' line — the system adds those.",
  "Use ONLY the facts given. Never invent names, phone numbers, fees, room numbers, dates or times.",
  "Copy every date, time and venue EXACTLY as written in the request.",
  "Never use placeholders such as [Name] or <date>. No markdown.",
].join("\n");

function promptFor(req: DraftRequest): string {
  return [
    `Category: ${req.category}`,
    `Topic: ${req.topic}`,
    `Department: ${req.department === "ALL" ? "All departments (college-wide)" : departmentName(req.department)}`,
    `Audience: ${audienceWords(req.audience)}`,
    req.eventDate ? `Date: ${formatDateIN(req.eventDate)}` : "",
    req.eventTime ? `Time: ${formatTime12(req.eventTime)}` : "",
    req.venue ? `Venue: ${req.venue}` : "",
    `Details from the staff member: ${req.details || "(none)"}`,
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Rejects a model draft that dropped or altered a fact, or that left a
 * placeholder in. Returns the list of problems (empty = acceptable).
 */
export function validateModelDraft(req: DraftRequest, draft: { subject: unknown; body: unknown }): string[] {
  const problems: string[] = [];
  const subject = typeof draft.subject === "string" ? draft.subject.trim() : "";
  const body = typeof draft.body === "string" ? draft.body.trim() : "";
  if (subject.length < 5 || subject.length > 160) problems.push("subject length");
  if (body.length < 60 || body.length > 3000) problems.push("body length");
  const all = `${subject}\n${body}`;
  if (/\[[^\]]*\]|<[^>]+>|lorem ipsum|xx-xx/i.test(all)) problems.push("placeholder");
  if (req.eventDate && !all.includes(formatDateIN(req.eventDate))) problems.push("date missing");
  if (req.eventTime && !all.includes(formatTime12(req.eventTime))) problems.push("time missing");
  if (req.venue && !all.toLowerCase().includes(req.venue.trim().toLowerCase())) problems.push("venue missing");
  // A phone number in the draft that the staff member did not type is invented.
  // (10+ digits once separators are removed — so a date like 22-12-2026 is not a "phone".)
  const phones = (all.match(/\+?\d[\d\s-]{8,}\d/g) ?? []).filter((p) => p.replace(/\D/g, "").length >= 10);
  const given = req.details.replace(/\D/g, "");
  if (phones.some((p) => !given.includes(p.replace(/\D/g, "")))) problems.push("invented number");
  return problems;
}

export async function draftCircular(
  req: DraftRequest,
  opts: { useModel?: boolean; budgetMs?: number } = {},
): Promise<Draft> {
  const started = Date.now();
  const useModel = opts.useModel ?? true;

  if (useModel) {
    const result = await generate({
      system: SYSTEM_PROMPT,
      prompt: promptFor(req),
      timeoutMs: Math.min(opts.budgetMs ?? MODEL_BUDGET_MS, MODEL_BUDGET_MS),
      json: true,
      temperature: 0.3,
      maxTokens: 900,
    });
    if (result) {
      const parsed = parseJsonObject(result.text);
      if (parsed && validateModelDraft(req, parsed as { subject: unknown; body: unknown }).length === 0) {
        return {
          subject: String(parsed.subject).trim(),
          body: String(parsed.body).trim().replace(/\n{3,}/g, "\n\n"),
          source: `ai:${result.provider}:${result.model}`,
          ms: Date.now() - started,
        };
      }
    }
  }

  const t = templateDraft(req);
  return { ...t, source: useModel ? "template (AI unavailable or failed validation)" : "template", ms: Date.now() - started };
}
