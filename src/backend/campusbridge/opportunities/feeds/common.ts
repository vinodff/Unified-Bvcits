// Shared parsing helpers for the opportunity feeds. All pure.

import { findSkills } from "../../skill-text";
import type { CbOppKind } from "../types";

export async function fetchWithTimeout(fetchImpl: typeof fetch, url: string, ms = 10_000, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetchImpl(url, {
      ...init,
      signal: controller.signal,
      headers: {
        "User-Agent": "CampusBridge/1.0 (BVCITS student opportunities feed)",
        Accept: "application/json, application/rss+xml, application/xml, text/csv, */*",
        ...(init.headers ?? {}),
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

export function stripHtml(html: string): string {
  return html
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|li|div|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

export function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s;
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

/** Any date-ish value → YYYY-MM-DD in IST, or null. */
export function toIsoDate(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const d = new Date(typeof value === "number" && value < 1e12 ? value * 1000 : (value as string | number));
  if (Number.isNaN(d.getTime())) return parseHumanDate(String(value));
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** "Dec 15, 2026" / "15 Dec 2026" / "15-12-2026" → 2026-12-15 */
export function parseHumanDate(s: string): string | null {
  const t = s.trim();
  let m = /^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/.exec(t);
  if (m && MONTHS[m[1].slice(0, 3).toLowerCase()]) return ymd(Number(m[3]), MONTHS[m[1].slice(0, 3).toLowerCase()], Number(m[2]));
  m = /^(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})$/.exec(t);
  if (m && MONTHS[m[2].slice(0, 3).toLowerCase()]) return ymd(Number(m[3]), MONTHS[m[2].slice(0, 3).toLowerCase()], Number(m[1]));
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(t);
  if (m) return ymd(Number(m[3]), Number(m[2]), Number(m[1]));
  return null;
}

function ymd(y: number, mo: number, d: number): string | null {
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * Devpost's "submission_period_dates" → the END date.
 *   "May 18 - 19, 2026"            → 2026-05-19
 *   "Nov 01 - Dec 15, 2026"        → 2026-12-15
 *   "Dec 18, 2026 - Jan 10, 2027"  → 2027-01-10
 */
export function endOfDateRange(range: string): string | null {
  const parts = range.split(/\s+-\s+/);
  const last = parts[parts.length - 1]?.trim() ?? "";
  const full = parseHumanDate(last);
  if (full) return full;
  const dayYear = /^(\d{1,2}),\s*(\d{4})$/.exec(last);
  const firstMonth = /^([A-Za-z]{3})/.exec(parts[0]?.trim() ?? "");
  if (dayYear && firstMonth && MONTHS[firstMonth[1].toLowerCase()]) {
    return ymd(Number(dayYear[2]), MONTHS[firstMonth[1].toLowerCase()], Number(dayYear[1]));
  }
  return null;
}

export function inferKind(text: string, hint?: CbOppKind): CbOppKind {
  const t = text.toLowerCase();
  if (/\bhackathon|hack\b|ideathon|codefest/.test(t)) return "hackathon";
  if (/\binternship|intern\b/.test(t)) return "internship";
  if (/scholarship|fellowship|grant\b/.test(t)) return "scholarship";
  if (/workshop|bootcamp|webinar|training/.test(t)) return "workshop";
  if (/competition|contest|challenge|quiz|olympiad|case study/.test(t)) return "competition";
  if (/\bjob\b|full[- ]time|fresher|hiring|graduate engineer/.test(t)) return "job";
  return hint ?? "competition";
}

export function inferYears(text: string): number[] {
  const t = text.toLowerCase();
  const years = new Set<number>();
  if (/final[- ]year/.test(t)) years.add(4);
  if (/pre[- ]final/.test(t)) years.add(3);
  for (const m of t.matchAll(/\b([1-4])(?:st|nd|rd|th)[- ]year/g)) years.add(Number(m[1]));
  return [...years].sort();
}

const BRANCH_PATTERNS: [string, RegExp][] = [
  ["CSE", /\bcse\b|computer science|\bit\b|information technology/],
  ["AIML", /\baiml\b|ai ?& ?ml|artificial intelligence (and|&) machine learning/],
  ["AIDS", /\baids\b|ai ?& ?ds|data science/],
  ["ECE", /\bece\b|electronics (and|&) communication|electronics/],
  ["EEE", /\beee\b|electrical/],
  ["MECH", /\bmech\b|mechanical/],
  ["CIVIL", /\bcivil\b/],
  ["MBA", /\bmba\b|management students|business school/],
  ["MCA", /\bmca\b/],
];

/** Branch codes named in an eligibility line. Empty means "not restricted". */
export function inferBranches(text: string): string[] {
  const t = text.toLowerCase();
  if (/all (branches|streams|disciplines)|any (branch|stream|discipline)|open to all/.test(t)) return [];
  return BRANCH_PATTERNS.filter(([, re]) => re.test(t)).map(([code]) => code);
}

export function skillsFrom(...texts: (string | null | undefined)[]): string[] {
  return findSkills(texts.filter(Boolean).join(" ")).slice(0, 12);
}

/** In-person events outside India are not reachable for our students. */
export function reachableFromIndia(mode: string | null, location: string | null): boolean {
  if (!mode || mode === "online" || mode === "hybrid") return true;
  if (!location) return true;
  return /india|andhra|telangana|hyderabad|bengaluru|bangalore|chennai|vizag|visakhapatnam|vijayawada|kakinada|amalapuram|pune|mumbai|delhi|noida|gurgaon|gurugram|kolkata|kochi|online/i.test(location);
}
