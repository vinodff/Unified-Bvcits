#!/usr/bin/env node
// npm run cb:perf — NFR.1: the assistant answers in under 5 seconds.
// Fires real HTTP requests at a RUNNING server (default http://localhost:3000)
// with some concurrency and reports p50 / p95 / max latency.
//
//   npm run cb:perf                      # 60 questions, 6 at a time
//   CB_URL=http://localhost:3200 npm run cb:perf
//
// Each simulated student gets its own X-Forwarded-For address, the way requests
// arrive through a reverse proxy, so the per-IP rate limit (20/min) is exercised
// realistically instead of throttling the whole test as one client.

const BASE = process.env.CB_URL || "http://localhost:3000";
const TOTAL = Number(process.env.CB_PERF_N || 60);
const CONCURRENCY = Number(process.env.CB_PERF_C || 6);
const LIMIT_MS = 5000;

const QUESTIONS = [
  "What is the B.Tech fee for convenor quota?",
  "CSE ఫీజు ఎంత?",
  "Who is the HOD of CSE?",
  "కాకినాడ నుంచి బస్సు ఫీజు ఎంత?",
  "What was the highest placement package?",
  "హాస్టల్ ఫీజు ఎంత?",
  "हॉस्टल फीस कितनी है?",
  "What time does the library close on Sundays?",
  "కౌన్సెలింగ్ కోడ్ ఏమిటి?",
  "How do I check my semester results?",
];

async function one(i) {
  const started = performance.now();
  const res = await fetch(`${BASE}/api/cb/assistant/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Forwarded-For": `198.18.${Math.floor(i / 200)}.${i % 200}` },
    body: JSON.stringify({ question: QUESTIONS[i % QUESTIONS.length] }),
  });
  const body = await res.json().catch(() => ({}));
  return { ms: performance.now() - started, status: res.status, serverMs: body?.answer?.latencyMs ?? null };
}

async function main() {
  try {
    await fetch(`${BASE}/api/cb/circulars/public`);
  } catch {
    console.error(`Cannot reach ${BASE}. Start the app first (npm run campusbridge), then run this.`);
    process.exit(1);
  }
  const results = [];
  let next = 0;
  const workers = Array.from({ length: CONCURRENCY }, async () => {
    while (next < TOTAL) {
      const i = next++;
      results.push(await one(i));
    }
  });
  const t0 = performance.now();
  await Promise.all(workers);
  const wall = performance.now() - t0;

  const ok = results.filter((r) => r.status === 200);
  const lat = ok.map((r) => r.ms).sort((a, b) => a - b);
  const pct = (p) => lat[Math.min(lat.length - 1, Math.floor((p / 100) * lat.length))] ?? NaN;
  const fmt = (n) => `${Math.round(n)} ms`;

  console.log(`CampusBridge assistant load test against ${BASE}`);
  console.log(`  requests      ${results.length} (${ok.length} OK, ${results.length - ok.length} failed), concurrency ${CONCURRENCY}`);
  console.log(`  throughput    ${(results.length / (wall / 1000)).toFixed(1)} req/s`);
  console.log(`  latency p50   ${fmt(pct(50))}`);
  console.log(`  latency p95   ${fmt(pct(95))}`);
  console.log(`  latency max   ${fmt(lat[lat.length - 1])}`);
  const pass = ok.length === results.length && lat[lat.length - 1] < LIMIT_MS;
  console.log(pass ? `PASS — every answer under ${LIMIT_MS} ms` : `FAIL — some answers failed or took ≥ ${LIMIT_MS} ms`);
  process.exitCode = pass ? 0 : 1;
}

main();
