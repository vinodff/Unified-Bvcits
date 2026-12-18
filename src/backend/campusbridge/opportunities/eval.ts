// Precision@k evaluation for the matcher (R2.2). Run: npm run cb:eval

import { addDaysIso } from "../time";
import { eligible, rankForProfile } from "./matcher";
import { EVAL_OPPORTUNITIES, EVAL_PROFILES, EVAL_TODAY, type EvalOpportunity, type EvalProfile } from "./eval-data";
import type { CbOpportunity, MatchProfile } from "./types";

export function precisionAtK(rankedIds: readonly string[], relevant: ReadonlySet<string>, k = 5): number {
  const top = rankedIds.slice(0, k);
  if (top.length === 0) return 0;
  return top.filter((id) => relevant.has(id)).length / k;
}

export function toCbOpportunity(o: EvalOpportunity, today = EVAL_TODAY): CbOpportunity {
  return {
    id: o.id,
    source: "curated",
    externalId: o.id,
    title: o.title,
    organization: o.organization,
    kind: o.kind,
    description: o.description,
    skills: o.skills,
    location: null,
    mode: null,
    eligibility: null,
    years: o.years ?? [],
    branches: o.branches ?? [],
    deadline: addDaysIso(today, o.days),
    applyUrl: `https://example.org/${o.id}`,
    isSample: true,
    fetchedAt: null,
  };
}

export function toMatchProfile(p: EvalProfile): MatchProfile {
  // `targets` is deliberately NOT passed — it is the answer key.
  return { id: p.id, department: p.department, studyYear: p.studyYear, skills: p.skills, interests: p.interests };
}

export interface ProfileEvalRow {
  profile: string;
  precisionAt5: number;
  relevantAvailable: number;
  top5: { id: string; domain: string; relevant: boolean; score: number }[];
}

export function runMatchingEval(k = 5): { k: number; meanPrecision: number; profiles: ProfileEvalRow[] } {
  const corpus = EVAL_OPPORTUNITIES.map((o) => toCbOpportunity(o));
  const byId = new Map(EVAL_OPPORTUNITIES.map((o) => [o.id, o]));

  const rows = EVAL_PROFILES.map((p) => {
    const mp = toMatchProfile(p);
    const relevant = new Set(
      corpus.filter((o) => p.targets.includes(byId.get(o.id)!.domain) && eligible(o, mp, EVAL_TODAY)).map((o) => o.id),
    );
    const ranked = rankForProfile(corpus, mp, EVAL_TODAY);
    const ids = ranked.map((r) => r.opportunity.id);
    return {
      profile: p.id,
      precisionAt5: precisionAtK(ids, relevant, k),
      relevantAvailable: relevant.size,
      top5: ranked.slice(0, k).map((r) => ({ id: r.opportunity.id, domain: byId.get(r.opportunity.id)!.domain, relevant: relevant.has(r.opportunity.id), score: r.score })),
    };
  });

  const meanPrecision = rows.reduce((s, r) => s + r.precisionAt5, 0) / rows.length;
  return { k, meanPrecision: Math.round(meanPrecision * 1000) / 1000, profiles: rows };
}
