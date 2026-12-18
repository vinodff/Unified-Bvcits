// Opportunity matching (R2.2): a ranked list per student.
//
// Method — hybrid lexical + concept ranking, no black box:
//   1. Hard eligibility filter: closed deadlines, wrong study year, wrong branch are removed.
//   2. BM25 relevance of each opportunity to a query built from the student's
//      skills (weight 2) and stated interests (weight 3), with concept expansion
//      so "build websites" also finds "React frontend intern".
//   3. Concept similarity (cosine) between the student's concept profile and the
//      opportunity's — catches matches that share no exact words.
//   4. Small bonuses for the kind of opportunity the student asked for and for
//      near deadlines.
// Every score comes with human-readable reasons so a student (or a mentor) can
// see WHY something ranked first. Precision@5 on 20 labelled profiles is
// measured by eval.ts / `npm run cb:eval`.

import { daysUntilIso } from "../time";
import { BRANCH_CONCEPTS, CONCEPT_LABELS, CONCEPTS, conceptsIn, tokenize } from "./text";
import type { CbOpportunity, MatchProfile } from "./types";

export interface MatchBreakdown {
  lexical: number;
  concept: number;
  kind: number;
  urgency: number;
}

/** Language-neutral reasons; the UI renders them through i18n, the API/Telegram use `reasons`. */
export type ReasonCode =
  | { code: "skills"; values: string[] }
  | { code: "interest"; values: string[] }
  | { code: "kind"; value: string }
  | { code: "year"; value: number }
  | { code: "closes"; value: number };

export interface MatchResult {
  opportunity: CbOpportunity;
  reasonCodes: ReasonCode[];
  /** 0-100 */
  score: number;
  breakdown: MatchBreakdown;
  reasons: string[];
  matchedSkills: string[];
  matchedConcepts: string[];
  daysLeft: number | null;
}

export const WEIGHTS = { lexical: 0.45, concept: 0.4, kind: 0.12, urgency: 0.05 } as const;

const K1 = 1.2;
const B = 0.75;

function oppText(o: CbOpportunity): string {
  return [o.title, o.title, o.skills.join(" "), o.skills.join(" "), o.description, o.kind].join(" ");
}

export function eligible(o: CbOpportunity, p: MatchProfile, today: string): boolean {
  if (o.deadline && o.deadline < today) return false;
  if (o.years.length && p.studyYear && !o.years.includes(p.studyYear)) return false;
  if (o.branches.length && p.department && !o.branches.includes(p.department.toUpperCase())) return false;
  return true;
}

function profileConcepts(p: MatchProfile): Map<string, number> {
  const weights = new Map<string, number>();
  const add = (c: string, w: number) => weights.set(c, (weights.get(c) ?? 0) + w);
  for (const [c, n] of conceptsIn(p.interests.join(" . "))) add(c, 1.0 * Math.min(n, 3));
  for (const [c, n] of conceptsIn(p.skills.join(" . "))) add(c, 0.6 * Math.min(n, 3));
  for (const c of BRANCH_CONCEPTS[(p.department ?? "").toUpperCase()] ?? []) add(c, 0.3);
  return weights;
}

function cosine(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (const v of a.values()) na += v * v;
  for (const v of b.values()) nb += v * v;
  for (const [k, v] of a) dot += v * (b.get(k) ?? 0);
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

function queryTerms(p: MatchProfile, concepts: Map<string, number>): Map<string, number> {
  const q = new Map<string, number>();
  const add = (text: string, w: number) => {
    for (const t of tokenize(text)) q.set(t, Math.max(q.get(t) ?? 0, w));
  };
  add(p.skills.join(" "), 2);
  add(p.interests.join(" "), 3);
  // Expansion: the student's strongest concepts contribute their vocabulary at a lower weight.
  const top = [...concepts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  for (const [c] of top) add(CONCEPTS[c].join(" "), 0.6);
  return q;
}

const KIND_WORDS: Record<string, RegExp> = {
  internship: /intern/i,
  hackathon: /hackathon|hack\b/i,
  competition: /competition|contest|challenge|quiz/i,
  scholarship: /scholarship|fellowship|financial/i,
  workshop: /workshop|course|certif|training|learn/i,
  job: /\bjob|placement|full[- ]time/i,
};

export function rankForProfile(opportunities: readonly CbOpportunity[], profile: MatchProfile, today: string): MatchResult[] {
  const candidates = opportunities.filter((o) => eligible(o, profile, today));
  if (!candidates.length) return [];

  const pConcepts = profileConcepts(profile);
  const q = queryTerms(profile, pConcepts);

  // BM25 statistics over the candidate set.
  const docs = candidates.map((o) => tokenize(oppText(o)));
  const avgdl = docs.reduce((s, d) => s + d.length, 0) / docs.length || 1;
  const df = new Map<string, number>();
  for (const d of docs) for (const t of new Set(d)) df.set(t, (df.get(t) ?? 0) + 1);
  const N = docs.length;
  const idf = (t: string) => Math.log(1 + (N - (df.get(t) ?? 0) + 0.5) / ((df.get(t) ?? 0) + 0.5));

  const raw = docs.map((d) => {
    const tf = new Map<string, number>();
    for (const t of d) tf.set(t, (tf.get(t) ?? 0) + 1);
    let s = 0;
    for (const [term, w] of q) {
      const f = tf.get(term);
      if (!f) continue;
      s += w * idf(term) * ((f * (K1 + 1)) / (f + K1 * (1 - B + (B * d.length) / avgdl)));
    }
    return s;
  });
  const maxRaw = Math.max(...raw, 1e-9);

  const wantedKinds = Object.entries(KIND_WORDS).filter(([, re]) => re.test(profile.interests.join(" "))).map(([k]) => k);
  const profileSkills = profile.skills.map((s) => s.toLowerCase().trim()).filter(Boolean);

  const results = candidates.map((o, i) => {
    const oConcepts = conceptsIn(`${o.title} ${o.skills.join(" ")} ${o.description}`);
    const lexical = raw[i] / maxRaw;
    const concept = cosine(pConcepts, oConcepts);
    const kind = wantedKinds.includes(o.kind) ? 1 : 0;
    const daysLeft = daysUntilIso(o.deadline, today);
    const urgency = daysLeft === null ? 0 : daysLeft <= 7 ? 1 : daysLeft <= 14 ? 0.6 : 0;

    const score = Math.round(
      100 * Math.min(1, WEIGHTS.lexical * lexical + WEIGHTS.concept * concept + WEIGHTS.kind * kind + WEIGHTS.urgency * urgency),
    );

    const hay = `${o.title} ${o.skills.join(" ")} ${o.description}`.toLowerCase();
    const matchedSkills = profileSkills.filter((s) => s.length > 1 && hay.includes(s)).slice(0, 5);
    const matchedConcepts = [...oConcepts.keys()].filter((c) => (pConcepts.get(c) ?? 0) >= 0.6);

    const reasons: string[] = [];
    const reasonCodes: ReasonCode[] = [];
    if (matchedSkills.length) {
      reasons.push(`Uses your skills: ${matchedSkills.join(", ")}`);
      reasonCodes.push({ code: "skills", values: matchedSkills });
    }
    if (matchedConcepts.length) {
      reasons.push(`Fits your interest in ${matchedConcepts.map((c) => CONCEPT_LABELS[c] ?? c).join(", ")}`);
      reasonCodes.push({ code: "interest", values: matchedConcepts });
    }
    if (kind) {
      reasons.push(`You asked for ${o.kind}s`);
      reasonCodes.push({ code: "kind", value: o.kind });
    }
    if (o.years.length && profile.studyYear) {
      reasons.push(`Open to year ${profile.studyYear}`);
      reasonCodes.push({ code: "year", value: profile.studyYear });
    }
    if (daysLeft !== null && daysLeft <= 7) {
      reasons.push(daysLeft === 0 ? "Closes today" : `Closes in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`);
      reasonCodes.push({ code: "closes", value: daysLeft });
    }

    return {
      opportunity: o,
      score,
      breakdown: {
        lexical: Math.round(lexical * 100) / 100,
        concept: Math.round(concept * 100) / 100,
        kind,
        urgency,
      },
      reasons,
      reasonCodes,
      matchedSkills,
      matchedConcepts,
      daysLeft,
    };
  });

  return results.sort((a, b) => b.score - a.score || (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999));
}
