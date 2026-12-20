// node scripts/capture-screenshots.mjs — submission screenshots of the CampusBridge dashboard.
//
// Read-only on purpose: it signs in with the demo role buttons, opens pages, asks the
// assistant and scores the sample résumé. It never approves, publishes or sends anything,
// so it is safe to run against a demo whose Telegram and email delivery are live.
// Requires the local demo (npm run bridge:local) on BRIDGE_BASE_URL (default :3011).
import assert from "node:assert/strict";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";

const base = new URL(process.env.BRIDGE_BASE_URL || "http://localhost:3011");
const local = new Set(["localhost", "127.0.0.1", "[::1]"]);
assert(local.has(base.hostname), "Requires the local demo server.");
const outDir = process.env.SCREENSHOT_DIR || "screenshots";
mkdirSync(outDir, { recursive: true });

const executablePath = [process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, process.env.CHROME_PATH,
  join(process.env.LOCALAPPDATA || "", "ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-win64/chrome-headless-shell.exe"),
  "C:/Program Files/Google/Chrome/Application/chrome.exe"].find(path => path && existsSync(path));

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 360, height: 800 };
const saved = [];
const failed = [];

async function shot(page, name, options = {}) {
  const path = join(outDir, name + ".png");
  await page.waitForTimeout(600);
  await page.screenshot({ path, ...options });
  saved.push(path);
  console.log("saved", path);
}

async function step(name, fn) {
  try { await fn(); } catch (error) { failed.push(`${name}: ${error.message.split("\n")[0]}`); console.error("FAIL", name, error.message.split("\n")[0]); }
}

async function session(browser, role, { viewport = DESKTOP, lang, keepTour = false } = {}) {
  const context = await browser.newContext({ baseURL: base.origin, viewport, reducedMotion: "reduce", locale: "en-IN", serviceWorkers: "block" });
  await context.route("**/*", route => local.has(new URL(route.request().url()).hostname) ? route.continue() : route.abort());
  if (lang) await context.addCookies([{ name: "campus_lang", value: lang, url: base.origin }]);
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  page.setDefaultNavigationTimeout(90_000);
  await page.goto("/login", { waitUntil: "load" });
  await page.waitForFunction(() => document.querySelector("form")?.dataset.ready === "true");
  await page.getByRole("button", { name: new RegExp("demo\\." + role + "@", "i") }).click();
  await page.waitForURL(url => url.pathname === "/dashboard", { waitUntil: "domcontentloaded" });
  await page.locator("#campusbridge").waitFor();
  const tour = page.getByRole("dialog", { name: "Portal tour" });
  if (!keepTour && await tour.isVisible().catch(() => false)) await tour.getByRole("button", { name: "Skip", exact: true }).click();
  return { context, page, tour };
}

async function open(page, path, heading) {
  await page.goto(path, { waitUntil: "load" });
  if (heading) await page.locator("h1").filter({ hasText: heading }).first().waitFor();
}

async function ask(page, question) {
  const chat = page.getByRole("dialog", { name: "BVCITS campus assistant" });
  await chat.waitFor();
  const before = await chat.locator("a, p, li").count();
  await chat.getByRole("textbox").fill(question);
  await chat.getByRole("button", { name: "Send" }).click();
  await page.waitForFunction(({ count }) => {
    const dialog = document.querySelector('[role="dialog"][aria-label="BVCITS campus assistant"], [role="dialog"]');
    return dialog && dialog.querySelectorAll("a, p, li").length > count + 1;
  }, { count: before }, { timeout: 30_000 });
  await page.waitForTimeout(4_000);
}

// SCREENSHOT_SET=core (R1–R5), extras (features beyond Phase 2) or all (default).
const set = process.env.SCREENSHOT_SET || "all";
const browser = await chromium.launch({ executablePath, headless: true });
try {
  if (set !== "extras") {
  await step("login", async () => {
    const context = await browser.newContext({ baseURL: base.origin, viewport: DESKTOP });
    const page = await context.newPage();
    await page.goto("/login", { waitUntil: "load" });
    await page.waitForFunction(() => document.querySelector("form")?.dataset.ready === "true");
    await shot(page, "00-login-four-demo-roles");
    await context.close();
  });

  // Student: onboarding, dashboard, R2 matches, alerts, résumé, R3 assistant, R4 denial.
  await step("student", async () => {
    const { context, page, tour } = await session(browser, "student", { keepTour: true });
    await step("R5-4 tour", async () => { await tour.waitFor({ timeout: 8_000 }); await shot(page, "R5-4-onboarding-tour-step1"); await tour.getByRole("button", { name: "Skip", exact: true }).click(); });
    await shot(page, "01-student-dashboard");
    await step("R2-2 student matches", async () => { await open(page, "/dashboard/opportunities", /Opportunities/i); await shot(page, "R2-2-student-ranked-opportunities"); });
    await step("R2-3 alerts", async () => { await open(page, "/dashboard/alerts", /Deadline alerts/i); await shot(page, "R2-3-deadline-alerts-3-days"); });
    await step("R2-4 resume", async () => {
      await open(page, "/dashboard/resume#feedback", /Improve Your Resume/i);
      await page.getByRole("button", { name: "Try a sample" }).click();
      const report = page.locator("section[aria-live=polite]");
      await report.getByRole("heading", { name: "Three improvements" }).waitFor();
      await report.scrollIntoViewIfNeeded();
      await shot(page, "R2-4-resume-score-and-3-improvements");
    });
    // A taller window keeps the question and the cited answer in one frame.
    await page.setViewportSize({ width: 1440, height: 1250 });
    await step("R3 english", async () => { await open(page, "/dashboard?assistant=1"); await ask(page, "Who is the HOD of CSE?"); await shot(page, "R3-1-assistant-english-with-citation"); });
    await step("R3 telugu", async () => {
      await open(page, "/dashboard?assistant=1");
      const chat = page.getByRole("dialog", { name: "BVCITS campus assistant" });
      await chat.getByRole("button", { name: "Switch language" }).click();
      await ask(page, "CSE HOD ఎవరు?");
      await shot(page, "R3-1-assistant-telugu-with-citation");
    });
    await step("R3 handoff", async () => { await open(page, "/dashboard?assistant=1"); await ask(page, "లైబ్రరీ ఫైన్ ఎంత?"); await shot(page, "R3-3-assistant-handoff-to-office"); });
    await page.setViewportSize(DESKTOP);
    await step("R4-1 403", async () => { await page.goto("/api/bridge/access?id=00000000-0000-0000-0000-000000000000"); await shot(page, "R4-1-student-calling-admin-api-gets-403"); });
    await context.close();
  });

  // Staff, HOD and admin views of R1 — opened, never submitted.
  await step("faculty", async () => {
    const { context, page } = await session(browser, "faculty");
    await open(page, "/dashboard/circulars/request", /Request a circular/i);
    // Filled to show the input; the form is never submitted.
    await page.getByLabel(/Subject/i).fill("Guest lecture on cloud computing");
    await page.getByLabel(/Request details/i).fill("Guest lecture by an industry speaker on 2 January 2027 at 10:00 AM in the CSE seminar hall. Third-year students attend with their ID cards.");
    await shot(page, "R1-1-staff-request-circular-form");
    await context.close();
  });
  await step("hod", async () => {
    const { context, page } = await session(browser, "hod");
    await step("review", async () => { await open(page, "/dashboard/circulars/review", /Review staff requests/i); await shot(page, "R1-2-hod-review-approve-edit-reject"); });
    await step("create", async () => { await open(page, "/dashboard/circulars/create", /Create circular/i); await shot(page, "R1-2-hod-create-circular"); });
    await context.close();
  });
  await step("admin", async () => {
    const { context, page } = await session(browser, "admin");
    await step("history", async () => {
      await open(page, "/dashboard/circulars/history", /Circular history/i);
      await shot(page, "R1-4-circular-history-list");
      // Opening a record shows each version with the user and time.
      await page.locator("main").getByText(/workshop|orientation|showcase/i).first().click();
      await page.waitForTimeout(1_500);
      await shot(page, "R1-4-circular-record-who-and-when", { fullPage: true });
    });
    await step("published", async () => { await open(page, "/dashboard/circulars", /Published circulars/i); await shot(page, "R1-3-published-circulars-portal"); });
    await step("channels", async () => { await open(page, "/dashboard/channels", /Telegram|scheduler/i); await shot(page, "R1-3-telegram-email-scheduler"); });
    await step("matches two students", async () => {
      await open(page, "/dashboard/matches", /Opportunities for/i);
      await shot(page, "R2-2-matches-student-1");
      await page.locator('select[name="student"]').selectOption("hardware");
      await page.getByRole("button", { name: "Show matches" }).click();
      await page.locator("h1").filter({ hasText: "Sai V" }).waitFor();
      await shot(page, "R2-2-matches-student-2-different-list");
    });
    await step("audit", async () => { await open(page, "/dashboard/audit", /Audit log/i); await shot(page, "R4-4-admin-audit-log"); });
    await context.close();
  });

  // R5 on a 360 px phone in Telugu and Hindi.
  for (const lang of ["te", "hi"]) {
    await step("phone " + lang, async () => {
      const { context, page } = await session(browser, "student", { viewport: PHONE, lang });
      const name = lang === "te" ? "telugu" : "hindi";
      await page.reload({ waitUntil: "load" });
      await page.locator("#campusbridge").waitFor();
      // The tour title is translated, so find it by its step counter. Its buttons are the
      // three languages, then Skip, then Next.
      const tour = page.getByRole("dialog").filter({ hasText: /1\s*\/\s*3/ });
      if (await tour.waitFor({ timeout: 6_000 }).then(() => true, () => false)) {
        await shot(page, `R5-4-onboarding-${name}-360px`);
        await tour.getByRole("button").nth(-2).click();
        await tour.waitFor({ state: "hidden" });
      }
      await shot(page, `R5-1-${name}-dashboard-360px`);
      await open(page, "/dashboard/opportunities");
      await shot(page, `R5-3-${lang === "te" ? "telugu" : "hindi"}-opportunities-360px`);
      await context.close();
    });
  }
  }

  // Beyond Phase 2: agent consoles, opened only. Nothing is run, generated or sent.
  if (set !== "core") {
    await step("value admin", async () => {
      const { context, page } = await session(browser, "admin");
      await step("opportunities agent", async () => { await open(page, "/dashboard/opportunities/agent"); await shot(page, "V1-opportunities-agent-daily-runs"); });
      await step("marketing studio", async () => { await open(page, "/admin/marketing-studio"); await page.waitForTimeout(2_000); await shot(page, "V2-marketing-studio"); });
      await step("placement console", async () => { await open(page, "/placement-portal/admin"); await shot(page, "V3-placement-cell-agent-console"); });
      await context.close();
    });
    await step("value student", async () => {
      const { context, page } = await session(browser, "student");
      await open(page, "/placement-portal/exams");
      await shot(page, "V3-student-company-practice-exams");
      await context.close();
    });
  }
} finally {
  await browser.close();
}
console.log(`\n${saved.length} screenshots in ${outDir}/`);
if (failed.length) { console.error(failed.join("\n")); process.exitCode = 1; }
