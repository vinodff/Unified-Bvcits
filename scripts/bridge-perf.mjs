// npm run bridge:perf — NFR: assistant latency over real HTTP, and the R4 rate limit.
// Signs in as the demo student on the local server, asks 15 questions in English,
// Telugu and Hindi, reports p50/p95/max, then shows the endpoint answering 429
// once the per-minute limit is used up. Run it at most once a minute.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";

const base = new URL(process.env.BRIDGE_BASE_URL || "http://localhost:3011");
assert(["localhost", "127.0.0.1", "[::1]"].includes(base.hostname), "Requires the local demo server.");
const executablePath = [process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, process.env.CHROME_PATH, chromium.executablePath(),
  join(process.env.LOCALAPPDATA || "", "ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-win64/chrome-headless-shell.exe"),
  "C:/Program Files/Google/Chrome/Application/chrome.exe"].find(path => path && existsSync(path));

const questions = [
  ["What is the counselling code?", "en"], ["How much is the hostel fee?", "en"], ["Which companies recruit students?", "en"],
  ["How many seats are there in CSE?", "en"], ["When will my exam results be released?", "en"],
  ["కౌన్సెలింగ్ కోడ్ ఏంటి?", "te"], ["హాస్టల్ ఫీజు ఎంత?", "te"], ["బీటెక్ ఫీజు ఎంత?", "te"],
  ["కాకినాడ బస్సు ఫీజు ఎంత?", "te"], ["సగటు ప్యాకేజీ ఎంత?", "te"],
  ["कॉलेज का पता क्या है?", "hi"], ["छात्रावास की फीस कितनी है?", "hi"], ["CSE में कितनी सीटें हैं?", "hi"],
  ["पुस्तकालय कब खुलता है?", "hi"], ["MBA की फीस कितनी है?", "hi"],
];

const browser = await chromium.launch({ executablePath, headless: true });
try {
  const page = await browser.newPage();
  await page.route("**/*", route => ["localhost", "127.0.0.1"].includes(new URL(route.request().url()).hostname)
    ? route.continue() : route.abort());
  await page.goto(base.origin + "/login", { waitUntil: "load", timeout: 90_000 });
  await page.waitForFunction(() => document.querySelector("form")?.dataset.ready === "true");
  await page.getByRole("button", { name: /demo\.student@/ }).click();
  await page.waitForURL("**/dashboard", { timeout: 60_000 });

  const ask = (query, lang) => page.request.post(base.origin + "/api/bridge/ask", { data: { query, lang }, maxRedirects: 0 });
  await ask("warm up", "en"); // the first request compiles the route in development mode

  const timings = [];
  for (const [query, lang] of questions) {
    const started = performance.now();
    const response = await ask(query, lang);
    const ms = performance.now() - started;
    assert.equal(response.status(), 200, query);
    const body = await response.json();
    assert.ok(body.answer && body.citations?.length, "Every answer cites a college record: " + query);
    timings.push(ms);
  }
  timings.sort((a, b) => a - b);
  const pick = q => timings[Math.min(timings.length - 1, Math.ceil(q * timings.length) - 1)];
  const p50 = pick(0.5), p95 = pick(0.95), max = timings.at(-1);
  console.log(`Assistant over HTTP · ${timings.length} questions (en/te/hi) · p50 ${p50.toFixed(0)} ms · p95 ${p95.toFixed(0)} ms · max ${max.toFixed(0)} ms`);
  assert.ok(p95 < 5000, "p95 must stay under 5 seconds");

  let limitedAt = 0;
  for (let i = 1; i <= 25 && !limitedAt; i++) {
    const response = await ask("What is the counselling code?", "en");
    if (response.status() === 429) limitedAt = i;
    else assert.equal(response.status(), 200);
  }
  assert.ok(limitedAt, "Expected HTTP 429 once the per-minute limit is reached");
  console.log(`Rate limit · HTTP 429 after ${questions.length + 1 + limitedAt - 1} requests in one minute (limit 20 per user per endpoint).`);
} finally {
  await browser.close();
}
