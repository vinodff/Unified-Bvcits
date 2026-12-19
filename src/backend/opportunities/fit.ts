import { normalizeSkill } from "../../shared/resume/skills";
import type { OpportunityPreferences } from "./preferences";
import { KIND_LABELS, type OpportunityRecord, type StudentContext } from "../../shared/opportunities/types";

/**
 * Keywords that indicate an opportunity is aimed at a department.
 *
 * Deliberately plain-text matching over the title and skills rather than
 * embeddings: it is inspectable, it costs nothing per request, and when it is
 * wrong a human can see exactly which word did it.
 */
const DEPARTMENT_KEYWORDS: Record<string, readonly string[]> = {
  CSE: ["cse", "computer science", "software", "sde", "developer", "backend", "frontend", "full stack", "python", "java", "web", "cloud", "devops", "javascript", "typescript", "react", "sql", "coding", "programming", "data structures", "algorithms", "machine learning", "ai", "cybersecurity"],
  "CSE (AI & ML)": ["machine learning", "ml", "ai", "artificial intelligence", "deep learning", "nlp", "computer vision", "data science", "python", "llm", "computer science", "cse"],
  "AI & DS": ["data science", "data analysis", "data analyst", "machine learning", "ai", "artificial intelligence", "analytics", "python", "sql", "statistics"],
  ECE: ["ece", "embedded", "vlsi", "iot", "electronics", "firmware", "signal processing", "rf", "semiconductor", "hardware"],
  EEE: ["eee", "electrical", "power", "energy", "plc", "scada", "grid", "renewable", "control systems"],
  Mechanical: ["mechanical", "cad", "manufacturing", "thermal", "automobile", "design engineer", "solidworks", "ansys"],
  Civil: ["civil", "structural", "construction", "autocad", "surveying", "geotechnical", "estimation"],
  MBA: ["mba", "marketing", "finance", "human resources", "business analyst", "sales", "operations", "consulting", "strategy"],
  MCA: ["mca", "software", "developer", "java", "javascript", "python", "full stack", "database", "dotnet", "sql", "programming"],
  "Basic Sciences & Humanities": ["research", "fellowship", "teaching", "physics", "chemistry", "mathematics", "communication"],
};
const ALL_TOPICS = [...new Set(Object.values(DEPARTMENT_KEYWORDS).flat())];

export type StudentProfile = StudentContext & {
  resumeSkills?: readonly string[];
  preferences?: OpportunityPreferences;
};

const SKILL_ALIASES = new Map([
  ["react.js", "react"], ["reactjs", "react"], ["react js", "react"],
  ["nodejs", "node.js"], ["node js", "node.js"],
  ["nextjs", "next.js"], ["next js", "next.js"],
  ["git version control", "git"], ["version control (git)", "git"],
  ["js", "javascript"], ["javascript (js)", "javascript"],
  ["ts", "typescript"], ["typescript (ts)", "typescript"],
]);

function skillKey(skill: string): string {
  const name = normalizeSkill(skill);
  return SKILL_ALIASES.get(name) ?? name;
}

export function studentSkillSet({ preferences, resumeSkills }: StudentProfile): Set<string> {
  return new Set([...(preferences?.skills ?? []), ...(resumeSkills ?? [])].map(skillKey).filter(Boolean));
}

export const FIT_WEIGHTS = {
  skills: 35,
  department: 20,
  interests: 10,
  role: 10,
  type: 10,
  location: 5,
  mode: 5,
  year: 5,
} as const;

export interface ProfileFit {
  /** Null means there was insufficient information to compare the two. */
  percent: number | null;
  /** Null when the listing or the student has no recognized subject area. */
  departmentMatches: string[] | null;
  matchedSkills: string[];
  missingSkills: string[];
  matchedPreferences: string[];
  unmatchedPreferences: string[];
  yearMatches: boolean | null;
}

/** Avoid treating "3 years of experience", ranges or graduation dates as a study year. */
function studyYearMatch(eligibility: string, year: number | null | undefined): boolean | null {
  if (!year || !eligibility) return null;
  const years = ["first", "second", "third", "fourth"];
  const ordinals = [...eligibility.toLowerCase().matchAll(/\b(first|second|third|fourth|1st|2nd|3rd|4th)\b/g)];
  if (ordinals.length !== 1 || /\b(or|above|below|onwards|except|excluding|final|penultimate|not)\b/i.test(eligibility)) {
    return null;
  }
  const [ordinal] = ordinals[0];
  if (!/\b(?:first|second|third|fourth|1st|2nd|3rd|4th)[\s-]+year\b/i.test(eligibility)) return null;
  return year === (Number.parseInt(ordinal, 10) || years.indexOf(ordinal) + 1);
}

/** Match full words while accepting common hyphenation, role and location variants. */
function words(value: string): string {
  return value.toLowerCase()
    .replace(/[^\p{L}\p{N}+#]+/gu, " ")
    .replace(/\bengineering\b/g, "engineer")
    .replace(/\b(?:software development engineer|sde)\b/g, "software engineer")
    .replace(/\b(front|back) end\b/g, "$1end")
    .replace(/\bbangalore\b/g, "bengaluru")
    .trim();
}

function containsPhrase(field: string, phrase: string): boolean {
  return Boolean(phrase) && (" " + field + " ").includes(" " + phrase + " ");
}

/** Only compare evidence supplied by both sides. Source quality and deadlines affect rank separately. */
export function profileFit(opportunity: OpportunityRecord, student: StudentProfile): ProfileFit {
  const { department, preferences } = student;
  const keywords = department && Object.hasOwn(DEPARTMENT_KEYWORDS, department)
    ? DEPARTMENT_KEYWORDS[department]
    : null;
  const fields = [opportunity.title, ...opportunity.skills, opportunity.eligibility ?? ""].map(words);
  const mentions = (topic: string) => fields.some((field) => containsPhrase(field, topic));
  const departmentMatches = keywords && ALL_TOPICS.some(mentions) ? keywords.filter(mentions) : null;

  const skills = studentSkillSet(student);
  const listed = new Set<string>();
  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];
  for (const skill of opportunity.skills) {
    const key = skillKey(skill);
    if (!skills.size || !key || listed.has(key)) continue;
    listed.add(key);
    (skills.has(key) ? matchedSkills : missingSkills).push(skill.trim());
  }
  const yearMatches = studyYearMatch(opportunity.eligibility ?? "", student.studyYear);

  const matchedPreferences: string[] = [];
  const unmatchedPreferences: string[] = [];
  let points = 0;
  let weight = 0;
  function comparePreference(label: string, matches: boolean, value: number) {
    (matches ? matchedPreferences : unmatchedPreferences).push(label);
    if (matches) points += value;
    weight += value;
  }

  if (departmentMatches) {
    // As in the original ranking, topic credit saturates at three distinct matches.
    points += FIT_WEIGHTS.department * Math.min(departmentMatches.length / 3, 1);
    weight += FIT_WEIGHTS.department;
  }
  if (listed.size) {
    points += FIT_WEIGHTS.skills * matchedSkills.length / listed.size;
    weight += FIT_WEIGHTS.skills;
  }
  if (preferences?.interests.length) {
    const description = words(opportunity.description ?? "");
    const interests = preferences.interests.filter((interest) =>
      mentions(words(interest)) || containsPhrase(description, words(interest))
    );
    comparePreference(interests.join(", ") || "interests", interests.length > 0, FIT_WEIGHTS.interests);
  }
  if (preferences?.preferredRoles.length && (opportunity.kind === "job" || opportunity.kind === "internship")) {
    const role = preferences.preferredRoles.find((role) => containsPhrase(fields[0], words(role)));
    comparePreference(role || "role", Boolean(role), FIT_WEIGHTS.role);
  }
  if (preferences?.preferredKinds.length) {
    const matches = preferences.preferredKinds.includes(opportunity.kind);
    comparePreference(matches ? KIND_LABELS[opportunity.kind] : "opportunity type", matches, FIT_WEIGHTS.type);
  }
  if (preferences?.workModes.length && opportunity.workMode) {
    const matches = preferences.workModes.includes(opportunity.workMode);
    const mode = opportunity.workMode[0].toUpperCase() + opportunity.workMode.slice(1);
    comparePreference(matches ? mode : "work mode", matches, FIT_WEIGHTS.mode);
  }
  if (preferences?.preferredLocations.length && opportunity.location && opportunity.workMode !== "remote") {
    const location = words(opportunity.location);
    const city = preferences.preferredLocations.find((city) => containsPhrase(location, words(city)));
    comparePreference(city || "location", Boolean(city), FIT_WEIGHTS.location);
  }
  // Year alone can explain eligibility, but says little about the subject fit.
  if (weight && yearMatches !== null) {
    if (yearMatches) points += FIT_WEIGHTS.year;
    weight += FIT_WEIGHTS.year;
  }
  const percent = weight ? Math.round(100 * points / weight) : null;
  return { percent, departmentMatches, matchedSkills, missingSkills, matchedPreferences, unmatchedPreferences, yearMatches };
}
