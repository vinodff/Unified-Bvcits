// Office directory for hand-offs (R3.3: "when unsure, hand over to the right office
// with contact details").
//
// HONESTY NOTE: BVCITS publishes ONE public phone line and ONE email (the college
// reception / principal's office — see src/data/bvcits-bot-knowledge.ts). Per-office
// direct numbers are not published, so every office below routes through that
// line, and the UI says so. When the college shares office extensions, put them in
// CB_OFFICE_CONTACTS (JSON: {"exams": {"phone": "...", "email": "..."}}) — no code change.

import { BVCITS_META } from "@/shared/data/bvcits-bot-knowledge";

export type OfficeId = "admissions" | "accounts" | "exams" | "placements" | "transport" | "hostel" | "department" | "library" | "scholarships" | "general";

export interface Office {
  id: OfficeId;
  name: { en: string; te: string; hi: string };
  phone: string;
  phoneHref: string;
  email: string;
  hours: string;
  /** True when the phone/email are the shared reception line, not a direct office line. */
  viaReception: boolean;
  /** Words (any of en/te/hi) that send a question to this office. */
  keywords: string[];
  /** Process words that name the office's own business (weight 3 vs 1) — "revaluation" beats "fee". */
  strong?: string[];
}

const RECEPTION = {
  phone: BVCITS_META.admissionsHelpline,
  phoneHref: BVCITS_META.admissionsHelplineHref,
  email: BVCITS_META.email,
  hours: "10:00 AM – 4:30 PM, Monday–Saturday",
};

const BASE: Omit<Office, "phone" | "phoneHref" | "email" | "hours" | "viaReception">[] = [
  { id: "exams", name: { en: "Examination Cell", te: "పరీక్షల విభాగం (Examination Cell)", hi: "परीक्षा विभाग (Examination Cell)" }, keywords: ["exam", "exams", "examination", "result", "results", "marks", "grade", "memo", "transcript", "పరీక్ష", "ఫలిత", "రిజల్ట్", "మార్కులు", "हॉल", "परीक्षा", "परिणाम", "रिजल्ट", "अंक"], strong: ["revaluation", "recounting", "supplementary", "hall ticket", "rv", "రీవాల్యుయేషన్", "సప్లిమెంటరీ", "पुनर्मूल्यांकन"] },
  { id: "accounts", name: { en: "Accounts Section (Fees)", te: "అకౌంట్స్ సెక్షన్ (ఫీజులు)", hi: "लेखा अनुभाग (शुल्क)" }, keywords: ["fee", "fees", "payment", "refund", "receipt", "challan", "due", "fine", "ఫీజు", "చెల్లింపు", "రీఫండ్", "रसीद", "फीस", "शुल्क", "भुगतान", "रिफंड"] },
  { id: "scholarships", name: { en: "Scholarship Cell", te: "స్కాలర్‌షిప్ విభాగం", hi: "छात्रवृत्ति प्रकोष्ठ" }, keywords: ["scholarship", "jvd", "vasathi", "reimbursement", "స్కాలర్", "విద్యా దీవెన", "వసతి దీవెన", "छात्रवृत्ति"] },
  { id: "admissions", name: { en: "Admissions Cell", te: "అడ్మిషన్స్ సెల్", hi: "प्रवेश प्रकोष्ठ" }, keywords: ["admission", "admissions", "apply", "eapcet", "ecet", "icet", "counselling", "seat", "seats", "lateral", "అడ్మిషన్", "ప్రవేశ", "సీటు", "సీట్లు", "प्रवेश", "एडमिशन", "सीट"] },
  { id: "placements", name: { en: "Training & Placement Cell", te: "ట్రైనింగ్ & ప్లేస్‌మెంట్ సెల్", hi: "प्रशिक्षण एवं प्लेसमेंट प्रकोष्ठ" }, keywords: ["placement", "placements", "recruiter", "company", "job", "internship", "offer", "package", "ప్లేస్", "ఉద్యోగ", "కంపెనీ", "प्लेसमेंट", "नौकरी", "कंपनी"] },
  { id: "transport", name: { en: "Transport Office", te: "రవాణా విభాగం (బస్సులు)", hi: "परिवहन कार्यालय" }, keywords: ["bus", "buses", "transport", "route", "pass", "బస్", "బస్సు", "రవాణా", "बस", "परिवहन"] },
  { id: "hostel", name: { en: "Hostel Office", te: "హాస్టల్ కార్యాలయం", hi: "छात्रावास कार्यालय" }, keywords: ["hostel", "mess", "warden", "room", "హాస్టల్", "మెస్", "వార్డెన్", "हॉस्टल", "छात्रावास", "मेस"] },
  { id: "library", name: { en: "Central Library", te: "సెంట్రల్ లైబ్రరీ", hi: "केंद्रीय पुस्तकालय" }, keywords: ["book", "books", "journal", "పుస్తక", "किताब"], strong: ["library", "librarian", "లైబ్రరీ", "గ్రంథాలయ", "पुस्तकालय", "लाइब्रेरी"] },
  { id: "department", name: { en: "Department Office (HOD)", te: "విభాగ కార్యాలయం (HOD)", hi: "विभाग कार्यालय (HOD)" }, keywords: ["hod", "department", "faculty", "syllabus", "attendance", "project", "విభాగ", "అధ్యాపక", "హాజరు", "विभाग", "उपस्थिति"] },
];

const GENERAL: Omit<Office, "phone" | "phoneHref" | "email" | "hours" | "viaReception"> = {
  id: "general",
  name: { en: "College Office (Reception)", te: "కాలేజీ ఆఫీస్ (రిసెప్షన్)", hi: "कॉलेज कार्यालय (रिसेप्शन)" },
  keywords: [],
};

function overrides(): Partial<Record<OfficeId, { phone?: string; email?: string; hours?: string }>> {
  try {
    return process.env.CB_OFFICE_CONTACTS ? JSON.parse(process.env.CB_OFFICE_CONTACTS) : {};
  } catch {
    return {};
  }
}

export function offices(): Office[] {
  const o = overrides();
  return [...BASE, GENERAL].map((b) => {
    const custom = o[b.id];
    return {
      ...b,
      phone: custom?.phone ?? RECEPTION.phone,
      phoneHref: custom?.phone ? `tel:${custom.phone.replace(/[^\d+]/g, "")}` : RECEPTION.phoneHref,
      email: custom?.email ?? RECEPTION.email,
      hours: custom?.hours ?? RECEPTION.hours,
      viaReception: !custom?.phone,
    };
  });
}

/** Picks the office whose keywords best match the question; the reception when none do. */
export function routeToOffice(question: string): Office {
  const q = ` ${question.toLowerCase()} `;
  let best: { office: Office; hits: number } | null = null;
  for (const office of offices()) {
    const has = (k: string) => (/^[a-z ]+$/.test(k) ? new RegExp(`[^a-z]${k}[^a-z]`).test(q) : q.includes(k));
    const hits = office.keywords.filter(has).length + 3 * (office.strong ?? []).filter(has).length;
    if (hits > 0 && (!best || hits > best.hits)) best = { office, hits };
  }
  return best?.office ?? offices().find((o) => o.id === "general")!;
}
