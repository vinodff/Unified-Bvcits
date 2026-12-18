// npm run cb:eval — the two measured results the Phase-2 spec asks for:
//   R2.2  precision@5 of opportunity matching on 20 labelled student profiles (target ≥ 0.6)
//   R3.2  accuracy of the campus assistant on 30 test questions, EN + TE (target ≥ 85%)
// Also writes docs/campusbridge/evidence/eval-results.md for the submission.

import { mkdirSync, writeFileSync } from "node:fs";
import { runMatchingEval } from "../src/backend/campusbridge/opportunities/eval";
import { runAssistantEval } from "../src/backend/campusbridge/assistant/eval";

async function main() {
  const m = runMatchingEval(5);
  const a = await runAssistantEval();

  const lines: string[] = [];
  lines.push("# CampusBridge evaluation results", "", `Generated ${new Date().toISOString()} by \`npm run cb:eval\`.`, "");
  lines.push("## R2.2 Opportunity matching — precision@5", "");
  lines.push(`**Mean precision@5: ${m.meanPrecision.toFixed(3)}** over ${m.profiles.length} profiles (target ≥ 0.6).`, "");
  lines.push("| Profile | P@5 | Relevant available | Top 5 (id+ = relevant) |", "|---|---|---|---|");
  for (const p of m.profiles) lines.push(`| ${p.profile} | ${p.precisionAt5.toFixed(1)} | ${p.relevantAvailable} | ${p.top5.map((x) => `${x.id}${x.relevant ? "+" : "−"}`).join(" ")} |`);
  lines.push("", "Labels: see `src/backend/campusbridge/opportunities/eval-data.ts` (synthetic corpus, hidden domain labels the matcher never sees).", "");
  lines.push("## R3.2 Campus assistant — 30 questions (15 English, 15 Telugu)", "");
  lines.push(`**Accuracy: ${(a.accuracy * 100).toFixed(1)}%** (${a.correct}/${a.total}, target ≥ 85%). Slowest answer: ${a.maxLatencyMs} ms (target < 5000 ms).`, "");
  lines.push("| # | Lang | Question | Result | Why |", "|---|---|---|---|---|");
  for (const r of a.rows) lines.push(`| ${r.id} | ${r.lang} | ${r.question} | ${r.correct ? "✅" : "❌"} | ${r.why} |`);
  const md = lines.join("\n") + "\n";

  mkdirSync("docs/campusbridge/evidence", { recursive: true });
  writeFileSync("docs/campusbridge/evidence/eval-results.md", md);

  console.log(`R2.2 matching   precision@5 = ${m.meanPrecision.toFixed(3)}  (target >= 0.6)  ${m.meanPrecision >= 0.6 ? "PASS" : "FAIL"}`);
  console.log(`R3.2 assistant  accuracy    = ${(a.accuracy * 100).toFixed(1)}% (${a.correct}/${a.total}, target >= 85%)  ${a.accuracy >= 0.85 ? "PASS" : "FAIL"}`);
  console.log(`NFR  assistant  slowest     = ${a.maxLatencyMs} ms (target < 5000 ms)  ${a.maxLatencyMs < 5000 ? "PASS" : "FAIL"}`);
  console.log("Details: docs/campusbridge/evidence/eval-results.md");
  if (m.meanPrecision < 0.6 || a.accuracy < 0.85) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
