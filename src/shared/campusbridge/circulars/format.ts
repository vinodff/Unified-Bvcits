// The college circular format. The AI writes only the subject and body; the
// letterhead, reference number, date, signatory and distribution list are
// added here, deterministically, so every circular looks the same and the
// model can never get the institution's name or address wrong.

export const LETTERHEAD = {
  name: "BVC INSTITUTE OF TECHNOLOGY & SCIENCE (AUTONOMOUS)",
  address: "Batlapalem, Amalapuram, Dr. B.R. Ambedkar Konaseema Dist., Andhra Pradesh – 533201",
  affiliation: "Approved by AICTE · Affiliated to JNTUK · NAAC 'A' Grade · NBA Accredited",
} as const;

const DEPARTMENT_NAMES: Record<string, string> = {
  CSE: "Computer Science & Engineering",
  AIML: "CSE (Artificial Intelligence & Machine Learning)",
  AIDS: "Artificial Intelligence & Data Science",
  ECE: "Electronics & Communication Engineering",
  EEE: "Electrical & Electronics Engineering",
  MECH: "Mechanical Engineering",
  CIVIL: "Civil Engineering",
  MBA: "Master of Business Administration",
  MCA: "Master of Computer Applications",
  ALL: "All Departments",
};

export function departmentName(code: string): string {
  return DEPARTMENT_NAMES[code] ?? code;
}

export const AUDIENCES = ["students", "staff", "all"] as const;
export type Audience = (typeof AUDIENCES)[number];

export function audienceLine(audience: string, department: string): string {
  const who = audience === "staff" ? "All Teaching & Non-Teaching Staff" : audience === "all" ? "All Students & Staff" : "All Students";
  return department === "ALL" ? `${who}` : `${who}, Department of ${departmentName(department)}`;
}

export function signatory(department: string): string {
  return department === "ALL" ? "Principal" : `Head of the Department, ${department}`;
}

/** DD-MM-YYYY in campus time — the format Indian college circulars use. */
export function formatDateIN(value: string | Date | null | undefined): string {
  if (!value) return "";
  const d = typeof value === "string" ? new Date(value.length === 10 ? `${value}T00:00:00+05:30` : value) : value;
  if (Number.isNaN(d.getTime())) return String(value);
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", day: "2-digit", month: "2-digit", year: "numeric" }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("day")}-${get("month")}-${get("year")}`;
}

/** "14:30" → "2:30 PM" */
export function formatTime12(value: string | null | undefined): string {
  if (!value) return "";
  const m = /^(\d{1,2}):(\d{2})/.exec(value);
  if (!m) return value;
  const h = Number(m[1]);
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m[2]} ${suffix}`;
}

export function refNumber(department: string, year: number, seq: number): string {
  return `BVCITS/${department}/CIR/${year}/${String(seq).padStart(3, "0")}`;
}

export interface FormattedCircular {
  letterhead: typeof LETTERHEAD;
  refNo: string;
  date: string;
  heading: "CIRCULAR";
  subject: string;
  paragraphs: string[];
  signatory: string;
  to: string;
  copyTo: string[];
}

export function formatCircular(input: {
  refNo: string | null;
  date: string | Date | null;
  subject: string;
  body: string;
  department: string;
  audience: string;
}): FormattedCircular {
  return {
    letterhead: LETTERHEAD,
    refNo: input.refNo ?? "(assigned on approval)",
    date: formatDateIN(input.date ?? new Date()),
    heading: "CIRCULAR",
    subject: input.subject,
    paragraphs: input.body
      .split(/\n{2,}/)
      .map((p) => p.replace(/\s*\n\s*/g, " ").trim())
      .filter(Boolean),
    signatory: signatory(input.department),
    to: audienceLine(input.audience, input.department),
    copyTo: ["The Principal", "All Notice Boards", "Office File"],
  };
}

/** Plain-text rendering, used for history snapshots and the Telegram fallback. */
export function circularToText(c: FormattedCircular): string {
  return [
    c.letterhead.name,
    c.letterhead.address,
    "",
    `Ref. No.: ${c.refNo}`.padEnd(48) + `Date: ${c.date}`,
    "",
    c.heading,
    "",
    `Sub: ${c.subject}`,
    "",
    ...c.paragraphs.flatMap((p) => [p, ""]),
    c.signatory.padStart(60),
    "",
    `To: ${c.to}`,
    `Copy to: ${c.copyTo.join(", ")}`,
  ].join("\n");
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Telegram HTML message (parse_mode=HTML), kept under Telegram's 4096-char limit. */
export function circularToTelegram(c: FormattedCircular, link?: string): string {
  const body = c.paragraphs.join("\n\n");
  const trimmed = body.length > 3200 ? `${body.slice(0, 3200)}…` : body;
  return [
    `<b>📢 BVCITS Circular</b>`,
    `<b>Ref:</b> ${escapeHtml(c.refNo)} · ${escapeHtml(c.date)}`,
    `<b>Sub:</b> ${escapeHtml(c.subject)}`,
    "",
    escapeHtml(trimmed),
    "",
    `— ${escapeHtml(c.signatory)}`,
    link ? `\n<a href="${escapeHtml(link)}">Read on the campus portal</a>` : "",
  ]
    .join("\n")
    .trim();
}
