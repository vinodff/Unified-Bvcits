// Resume feedback (R2.4): a score out of 100 with exactly 3 specific improvements.
//
// Reuses the existing deterministic resume engine (src/lib/resume): the same
// scoreResume() the optimizer uses, so this number and the optimizer's
// "before" score agree. Improvements are SPECIFIC: they quote the student's
// own weak bullet, name the missing skills, or name the missing section —
// never generic advice like "make it better".

// Imported module-by-module: the @/shared/resume barrel also re-exports the optimizer
// pipeline, which pulls in server-only model code this feature does not need.
import { checkAts } from "@/shared/resume/ats";
import { reviewBullets } from "@/shared/resume/bullets";
import { analyzeGap } from "@/shared/resume/gap";
import { parsePastedResume } from "@/shared/resume/parse-paste";
import { extractRequirements } from "@/shared/resume/requirements";
import { rankSkillGaps, scoreResume } from "@/shared/resume/scoring";
import type { ResumeSections } from "@/shared/resume/types";
import { skillText } from "./skill-text";

/** Target roles a student can score against without pasting a job description. */
export const TARGET_ROLES: Record<string, { label: string; text: string }> = {
  software: {
    label: "Software Developer Intern",
    text: "Software developer intern. Required: Java or Python, data structures and algorithms, Git, SQL, REST APIs, object-oriented programming. Nice to have: JavaScript, React, Node.js, Docker, Linux. Problem solving, teamwork, unit testing.",
  },
  web: {
    label: "Web Developer Intern",
    text: "Web developer intern. Required: HTML, CSS, JavaScript, React, Node.js, REST APIs, Git. Nice to have: TypeScript, MongoDB, SQL, Next.js, responsive design, deployment.",
  },
  data: {
    label: "Data Analyst Intern",
    text: "Data analyst intern. Required: SQL, Excel, Python, Pandas, data visualization, statistics. Nice to have: Power BI, Tableau, dashboards, data cleaning, communication.",
  },
  ml: {
    label: "Machine Learning Intern",
    text: "Machine learning intern. Required: Python, machine learning, scikit-learn, Pandas, NumPy, deep learning, TensorFlow or PyTorch. Nice to have: NLP, computer vision, SQL, Git, model deployment.",
  },
  embedded: {
    label: "Embedded / Electronics Intern",
    text: "Embedded systems intern. Required: C, embedded systems, microcontrollers, Arduino, electronics, debugging. Nice to have: IoT, Raspberry Pi, MATLAB, PCB design, Verilog, Python.",
  },
  core: {
    label: "Core Engineering (Mech/Civil/EEE) Intern",
    text: "Core engineering intern. Required: AutoCAD, MATLAB, technical drawing, project work, teamwork, communication. Nice to have: SolidWorks, ANSYS, STAAD Pro, Excel, site or plant exposure.",
  },
};

export interface Improvement {
  id: string;
  title: string;
  detail: string;
  /** Rough points this change could add — used only to order suggestions. */
  impact: number;
}

export interface ResumeFeedback {
  score: number;
  subScores: { keywordMatch: number; atsCompatibility: number; impactLanguage: number; roleAlignment: number };
  targetLabel: string;
  improvements: [Improvement, Improvement, Improvement];
  matchedSkills: string[];
  missingSkills: string[];
}

function bullets(sections: ResumeSections): string[] {
  return [...sections.experience.flatMap((e) => e.bullets), ...sections.projects.flatMap((p) => p.bullets)].map((b) => b.trim()).filter(Boolean);
}

function quote(s: string, n = 90): string {
  const t = s.replace(/\s+/g, " ").trim();
  return `“${t.length > n ? `${t.slice(0, n - 1)}…` : t}”`;
}

export function resumeFeedback(resumeText: string, target: { role?: string; jobDescription?: string } = {}): ResumeFeedback {
  const sections = parsePastedResume(resumeText);
  const role = TARGET_ROLES[target.role ?? "software"] ?? TARGET_ROLES.software;
  const targetText = skillText(target.jobDescription?.trim() || role.text);
  const targetLabel = target.jobDescription?.trim() ? "the job description you pasted" : role.label;

  const requirements = extractRequirements({ kind: "text", jdText: targetText });
  const score = scoreResume(sections, requirements, targetText);
  const gap = analyzeGap(sections, requirements);
  const ats = checkAts(sections);
  const weak = reviewBullets(bullets(sections));
  const allBullets = bullets(sections);

  const candidates: Improvement[] = [];

  // 1. Missing skills the target asks for, most-mentioned first.
  if (gap.missingSkills.length) {
    const order = ["critical", "high", "moderate"];
    const lowerTarget = targetText.toLowerCase();
    // Most-repeated first; ties go to whatever the posting lists first ("Required" before "Nice to have").
    const ranked = rankSkillGaps(gap.missingSkills, targetText)
      .sort((a, b) => order.indexOf(a.severity) - order.indexOf(b.severity) || lowerTarget.indexOf(a.skill) - lowerTarget.indexOf(b.skill))
      .slice(0, 3)
      .map((g) => g.skill);
    const share = gap.missingSkills.length / Math.max(requirements.skills.length, 1);
    candidates.push({
      id: "skills",
      title: `Show evidence of ${ranked.join(", ")}`,
      detail: `${targetLabel} asks for ${ranked.join(", ")}, which your resume never mentions. If you have used them, add them to Skills AND to a project bullet that says what you built with them (only claim what you have actually done).`,
      impact: Math.round(35 * share),
    });
  }

  // 2. The weakest bullet, quoted, with what to change.
  if (weak.length) {
    const worst = [...weak].sort((a, b) => b.issues.length - a.issues.length)[0];
    const noNumber = worst.issues.some((i) => i.includes("number"));
    const weakVerb = worst.issues.some((i) => i.includes("verb") || i.includes("passive"));
    candidates.push({
      id: "bullet",
      title: "Rewrite your weakest bullet",
      detail: `${quote(worst.bullet)} — ${[weakVerb ? "start with a strong action verb (Built, Automated, Led)" : "", noNumber ? "add a real number (users, %, time saved, team size)" : ""].filter(Boolean).join(" and ")}. ${weak.length > 1 ? `${weak.length - 1} other bullet${weak.length - 1 === 1 ? " has" : "s have"} the same problem.` : ""}`.trim(),
      impact: Math.round(20 * Math.min(1, weak.length / Math.max(allBullets.length, 1)) + 5),
    });
  }

  // 3. Structural / ATS gaps — the first concrete issue.
  if (ats.issues.length) {
    candidates.push({
      id: "ats",
      title: "Fix a structural gap recruiters' scanners check",
      detail: ats.issues[0] + (ats.issues.length > 1 ? ` (Also: ${ats.issues[1]})` : ""),
      impact: Math.round((100 - ats.score) * 0.25),
    });
  }

  // 4. No quantified impact anywhere.
  const withNumbers = allBullets.filter((b) => /\d/.test(b)).length;
  if (allBullets.length && withNumbers / allBullets.length < 0.3) {
    candidates.push({
      id: "numbers",
      title: "Quantify your results",
      detail: `Only ${withNumbers} of your ${allBullets.length} bullets contain a number. Add measurable results — accuracy %, users, records processed, time saved — to at least half of them.`,
      impact: 8,
    });
  }

  // 5. Role alignment: summary that doesn't speak the target's language.
  if (score.subScores.roleAlignment < 60) {
    candidates.push({
      id: "summary",
      title: `Tailor your summary to ${role.label}`,
      detail: sections.summary.trim()
        ? `Your summary does not use the vocabulary of ${targetLabel}. Rewrite its first line to name the role and your two strongest matching skills${gap.matchedSkills.length ? ` (e.g. ${gap.matchedSkills.slice(0, 2).join(", ")})` : ""}.`
        : `Add a 2-line summary at the top that names the role you want and your strongest matching skills${gap.matchedSkills.length ? ` (e.g. ${gap.matchedSkills.slice(0, 2).join(", ")})` : ""}.`,
      impact: Math.round((60 - score.subScores.roleAlignment) * 0.2),
    });
  }

  // Lower-impact polish, so there are always three concrete suggestions.
  const lower = resumeText.toLowerCase();
  if (!/github\.com|gitlab\.com|portfolio|linkedin\.com/.test(lower)) {
    candidates.push({ id: "links", title: "Add a GitHub or portfolio link", detail: "Recruiters for internships check code. Put your GitHub (with pinned projects) or a portfolio link next to your email.", impact: 3 });
  }
  if (!sections.certifications.length) {
    candidates.push({ id: "certs", title: "List relevant certifications", detail: "Add any NPTEL, Cisco Networking Academy, or platform certificates relevant to the role in a Certifications section.", impact: 2 });
  }
  candidates.push({ id: "tailor", title: "Keep one page and order by relevance", detail: "Put the project most relevant to this role first and trim older or unrelated items so the resume fits on one page.", impact: 1 });

  const seen = new Set<string>();
  const top = candidates
    .sort((a, b) => b.impact - a.impact)
    .filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)))
    .slice(0, 3) as [Improvement, Improvement, Improvement];

  return {
    score: score.overall,
    subScores: score.subScores,
    targetLabel,
    improvements: top,
    matchedSkills: gap.matchedSkills,
    missingSkills: gap.missingSkills,
  };
}
