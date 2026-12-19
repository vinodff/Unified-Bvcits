import type { OpportunityRecord, OpportunityKind } from "../../shared/opportunities/types";
import type { StudentProfile, ProfileFit } from "../opportunities/fit";
import { parsePreferences } from "../opportunities/preferences";
import { daysUntil, rankOpportunities } from "../opportunities/score";
import { classifyHost } from "../opportunities/sources";
import { fromRow } from "../opportunities/records";
import { locale, tri, type Lang } from "../../shared/bridge/shared";

const samples = {
  web: {
    department: "CSE", studyYear: 3,
    preferences: parsePreferences({
      skills: ["JavaScript", "React", "HTML", "CSS", "Python", "Git"],
      interests: ["Web development", "Frontend"], preferredKinds: ["internship", "hackathon"],
      preferredRoles: ["Software Engineer", "Frontend Developer"],
    }),
  },
  hardware: {
    department: "ECE", studyYear: 2,
    preferences: parsePreferences({
      skills: ["C++", "Python", "IoT", "Arduino", "Electronics", "Sensors", "Robotics"],
      interests: ["Hardware", "Robotics", "Embedded systems"], preferredKinds: ["internship", "competition"],
      preferredRoles: ["Hardware Engineer", "Embedded Engineer"],
    }),
  },
} satisfies Record<string, StudentProfile>;

export function sampleProfile(id: unknown): StudentProfile {
  return id === "hardware" ? samples.hardware : samples.web;
}

export function safeListing(url: string) {
  if (!URL.canParse(url)) return false;
  const { protocol, username, password, port, hostname } = new URL(url);
  const tier = classifyHost(hostname);
  return protocol === "https:" && !username && !password && !port && (tier === "official" || tier === "aggregator");
}

export function rankedMatches(rows: Record<string, unknown>[], profile: StudentProfile, now: Date) {
  const listings: OpportunityRecord[] = [];
  for (const row of rows) {
    const item = fromRow(row);
    if (!item || item.status !== "verified" || row.retired_at || !safeListing(item.applyUrl)) continue;
    if (row.last_check_result === "gone" || row.last_check_result === "expired") continue;
    if (item.closesAt && Date.parse(item.closesAt) <= now.getTime()) continue;
    if (item.deadline && (daysUntil(item.deadline, now) ?? -1) < 0) continue;
    listings.push(item);
  }
  return rankOpportunities(listings, profile, now, "fit");
}

export function kindLabel(kind: OpportunityKind, lang: Lang) {
  const names: Record<OpportunityKind, [string, string, string]> = {
    job: ["Job", "ఉద్యోగం", "नौकरी"],
    internship: ["Internship", "ఇంటర్న్‌షిప్", "इंटर्नशिप"],
    competition: ["Competition", "పోటీ", "प्रतियोगिता"],
    event: ["Event", "కార్యక్రమం", "कार्यक्रम"],
    hackathon: ["Hackathon", "హ్యాకథాన్", "हैकाथॉन"],
    fellowship: ["Fellowship", "ఫెలోషిప్", "फेलोशिप"],
    workshop: ["Workshop", "శిక్షణా శిబిరం", "कार्यशाला"],
    scholarship: ["Scholarship", "ఉపకార వేతనం", "छात्रवृत्ति"],
    webinar: ["Webinar", "వెబినార్", "वेबिनार"],
    ambassador: ["Campus Ambassador", "క్యాంపస్ ప్రతినిధి", "कैंपस एंबेसडर"],
  };
  return tri(lang, ...names[kind]);
}

export function dueLabel(deadline: string, lang: Lang, closesAt?: string | null) {
  const date = closesAt ? new Date(closesAt) : new Date(deadline + "T00:00:00+05:30");
  const display = new Intl.DateTimeFormat(locale(lang), {
    dateStyle: "medium", timeStyle: closesAt ? "short" : undefined, timeZone: "Asia/Kolkata",
  }).format(date);
  return tri(lang, `Apply by ${display}`, `దరఖాస్తు గడువు ${display}`, `अंतिम तिथि ${display}`) + (closesAt ? " IST" : "");
}

export function matchReasons(item: OpportunityRecord, fit: ProfileFit, lang: Lang) {
  const reasons: string[] = [];
  if (fit.matchedSkills.length) {
    reasons.push(tri(lang, "Matching skills", "సరిపోలిన నైపుణ్యాలు", "मेल खाते कौशल") + " · " + fit.matchedSkills.join(", "));
  }
  if (fit.departmentMatches?.length) {
    reasons.push(tri(lang, "Department topics", "విభాగానికి సంబంధించిన అంశాలు", "विभाग के विषय") + " · " + fit.departmentMatches.slice(0, 3).join(", "));
  }
  if (fit.matchedPreferences.length) {
    const labels = fit.matchedPreferences.map(value => {
      if (value === "Onsite") return tri(lang, "On-site", "కార్యాలయంలో", "कार्यालय में");
      if (value === "Remote") return tri(lang, "Remote", "ఇంటి నుండి", "घर से");
      if (value === "Hybrid") return tri(lang, "Hybrid", "హైబ్రిడ్", "हाइब्रिड");
      return value === kindLabel(item.kind, "en") ? kindLabel(item.kind, lang) : value;
    });
    reasons.push(tri(lang, "Matches your preferences", "మీ ప్రాధాన్యాలకు సరిపోతుంది", "आपकी पसंद से मेल") + " · " + labels.join(", "));
  }
  if (fit.yearMatches === false) reasons.push(tri(lang, "Check the required year of study.", "అవసరమైన చదువు సంవత్సరం చూడండి.", "अध्ययन वर्ष की पात्रता जाँचें।"));
  if (fit.missingSkills.length) {
    reasons.push(tri(lang, "Skills missing from profile", "ప్రొఫైల్‌లో లేని నైపుణ్యాలు", "प्रोफ़ाइल में शामिल नहीं") + " · " + fit.missingSkills.join(", "));
  }
  if (!reasons.length) reasons.push(fit.percent === null
    ? tri(lang, "Too little information to score.", "స్కోర్‌కు తగిన సమాచారం లేదు.", "स्कोर के लिए जानकारी कम है।")
    : tri(lang, "No shared preferences found.", "ఉమ్మడి ప్రాధాన్యాలు లేవు.", "पसंद से कोई मेल नहीं मिला।"));
  return reasons;
}
