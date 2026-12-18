// Browser-safe exports. The model-backed pipeline lives under src/backend/resume.

export * from "./types";
export { scoreResume, rankSkillGaps } from "./scoring";
export { buildEvidenceReport } from "./evidence";
export { optimizeDeterministically, mergeModelRewrite } from "./rewrite";
export { extractRequirements } from "./requirements";
export { analyzeGap, resumeSkillSet } from "./gap";
export { computeKeywordCoverage, renderedResumeText } from "./keyword-coverage";
export { checkAts } from "./ats";
export { reviewBullet, reviewBullets, type BulletFeedback } from "./bullets";
export { parsePastedResume } from "./parse-paste";
export { extractSkillsFromText, splitSkillList, isKnownSkill, normalizeSkill, KNOWN_SKILLS } from "./skills";
export { fromResumeRow, fromOptimizationRow, RESUME_COLUMNS, OPTIMIZATION_COLUMNS } from "./records";
