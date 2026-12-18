// Accuracy evaluation for the assistant (R3.2) and latency (NFR.1).

import { answerQuestion, getIndex, search } from "./answer";
import { ASSISTANT_EVAL, type AssistantEvalCase } from "./eval-data";

export interface AssistantEvalRow {
  id: string;
  lang: string;
  question: string;
  correct: boolean;
  why: string;
  latencyMs: number;
  answer: string;
}

export async function gradeCase(c: AssistantEvalCase): Promise<AssistantEvalRow> {
  const a = await answerQuestion(null, c.question, { usePolish: false });
  let correct: boolean;
  let why: string;
  if (c.handoff) {
    correct = a.handoff?.office === c.handoff;
    why = correct ? `handed off to ${c.handoff}` : `expected handoff to ${c.handoff}, got ${a.handoff ? a.handoff.office : "an answer"}`;
  } else {
    const index = await getIndex(null);
    const cited = search(index, c.question, 2)
      .slice(0, a.citations.length)
      .map((h) => h.passage.docId);
    const hasText = (c.expect ?? []).some((e) => a.answer.includes(e));
    const hasDoc = !c.doc || cited.includes(c.doc);
    correct = !a.handoff && hasText && hasDoc;
    why = correct ? "answer + citation ok" : a.handoff ? "handed off instead of answering" : !hasText ? `missing ${JSON.stringify(c.expect)}` : `wrong source (${cited.join(",")})`;
  }
  return { id: c.id, lang: c.lang, question: c.question, correct, why, latencyMs: a.latencyMs, answer: a.answer };
}

export async function runAssistantEval() {
  const rows: AssistantEvalRow[] = [];
  for (const c of ASSISTANT_EVAL) rows.push(await gradeCase(c));
  const correct = rows.filter((r) => r.correct).length;
  const latencies = rows.map((r) => r.latencyMs).sort((a, b) => a - b);
  return {
    total: rows.length,
    correct,
    accuracy: Math.round((correct / rows.length) * 1000) / 1000,
    maxLatencyMs: latencies[latencies.length - 1] ?? 0,
    rows,
  };
}
