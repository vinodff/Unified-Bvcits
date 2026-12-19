// Run against the local demo with node scripts/bridge-e2e.mjs.
// BRIDGE_BASE_URL and PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH override defaults.
// No credentials, screenshots or saved browser profiles are required.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
import axe from "axe-core";

const local = new Set(["localhost", "127.0.0.1", "[::1]"]);
const base = new URL(process.env.BRIDGE_BASE_URL || "http://localhost:3011");
assert(local.has(base.hostname) && /^https?:$/.test(base.protocol), "Requires a local demo server.");
const shell = join(process.env.LOCALAPPDATA || "", "ms-playwright", "chromium_headless_shell-1255",
  "chrome-headless-shell-win64", "chrome-headless-shell.exe");
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || process.env.CHROME_PATH
  || (process.env.LOCALAPPDATA && existsSync(shell) ? shell : undefined);

const common = ["circulars", "matches", "ask"];
const staff = [...common, "circulars/history"];
const expected = {
  student: [...common, "alerts", "feedback"],
  faculty: [...staff, "circulars/request"],
  hod: [...staff, "circulars/review", "circulars/create"],
  admin: [...staff, "circulars/schedule", "feedback", "audit", "access", "channels"],
};
const headings = {
  circulars: /Published circulars/i, matches: /Opportunities for/i, ask: /Welcome/i,
  "circulars/request": /Request a circular/i, "circulars/review": /Review staff requests/i,
  "circulars/create": /Create circular/i,
  "circulars/history": /Circular history/i, "circulars/schedule": /Schedule publication/i,
  feedback: /Résumé feedback/i, alerts: /Deadline alerts/i, audit: /Audit log/i,
  access: /Campus access/i, channels: /Telegram|scheduler/i,
};
// Cards that open an existing tool rather than a page of their own.
function target(role, card) {
  if (card === "ask") return { href: "/dashboard?assistant=1", path: "/dashboard" };
  if (role === "student" && card === "matches") return { href: "/dashboard/opportunities", path: "/dashboard/opportunities", heading: /Opportunities/i };
  if (role === "student" && card === "feedback") return { href: "/dashboard/resume#feedback", path: "/dashboard/resume", heading: /Improve Your Resume/i };
  return { href: "/dashboard/" + card, path: "/dashboard/" + card };
}

const issues = [];
let opened = 0;
function issue(label, message) {
  const text = `${label} — ${message.split("\n").slice(0,3).join(" ")}`;
  issues.push(text);
  console.error("FAIL", text);
}

async function checkWidth(page, label) {
  const { content, screen } = await page.evaluate(async () => {
    await document.fonts.ready;
    return { content: document.documentElement.scrollWidth, screen: window.innerWidth };
  });
  if (content > screen + 1) issue(label, `page width ${content}px at ${screen}px`);
}

async function auditDashboard(page, role) {
  await page.addScriptTag({ content: axe.source });
  const violations = await page.evaluate(async () => {
    const report = await window.axe.run(document, { resultTypes: ["violations"] });
    return report.violations.map(rule => ({
      id: rule.id, impact: rule.impact, count: rule.nodes.length, example: rule.nodes[0]?.target.join(" "),
    }));
  });
  const critical = violations.filter(v => v.impact === "critical");
  for (const v of critical) issue(role, `axe ${v.id} × ${v.count}, ${v.example}`);
  console.log(`${role} dashboard axe · ${critical.length} critical`, violations.map(v => `${v.impact}/${v.id} × ${v.count} ${v.example}`).join(", "));
}

async function checkLanguage(page) {
  const picker = page.locator(".portal-language select");
  for (const [lang, heading] of [["te", "మీ సాధనాలు"], ["hi", "आपके साधन"], ["en", "Your tools"]]) {
    await picker.selectOption(lang);
    await page.locator("#bridge-heading").filter({ hasText: heading }).waitFor();
    assert.equal(await picker.inputValue(), lang);
    await checkWidth(page, "dashboard/" + lang);
  }
  console.log("Language switching · Telugu, Hindi, English");
}

async function checkTools(page, role, card) {
  if (card === "ask") {
    // Ask CampusBridge opens the campus chat assistant over the dashboard.
    const chat = page.getByRole("dialog", { name: "BVCITS campus assistant" });
    await chat.waitFor();
    await chat.getByRole("textbox").fill("What is the counselling code?");
    await chat.getByRole("button", { name: "Send" }).click();
    await chat.getByText(/BVTS/).first().waitFor();
    await chat.locator('a[href^="/campus-records#"]').first().waitFor();
    await chat.getByRole("button", { name: "Close assistant" }).click();
    console.log(role + " ask · chat answered with a cited source");
  }
  if (role === "student" && card === "feedback") {
    await page.getByRole("button", { name: "Try a sample" }).click();
    const report = page.locator("section[aria-live=polite]");
    await report.getByRole("heading", { name: "Three improvements" }).waitFor();
    assert.equal(await report.locator("ol li").count(), 3);
    assert.match(await report.locator("strong").first().innerText(), /^\d+\/100$/);
    console.log("Résumé feedback · sample score and three suggestions");
  }
  if (card === "matches" && role !== "student") {
    const selector = page.locator('select[name="student"]');
    assert.equal(await selector.count(), role === "student" ? 0 : 1);
    if (role === "admin") {
      await selector.selectOption("hardware");
      await page.getByRole("button", { name: "Show matches" }).click();
      await page.locator("h1").filter({ hasText: "Sai V" }).waitFor();
    }
    const listings = await page.locator("ol article").count();
    if (listings) {
      await page.locator("ol article strong").filter({ hasText: /Fit \d+\/100/ }).first().waitFor();
      await page.locator('ol article a[href^="https://"]').first().waitFor();
    }
    console.log(`${role} matches · ${listings} open listings`);
  }
}

async function checkRole(browser, role, cards) {
  const context = await browser.newContext({
    baseURL: base.origin, viewport: { width: 360, height: 800 }, reducedMotion: "reduce",
    serviceWorkers: "block", locale: "en-IN",
  });
  try {
    // Keep the smoke test on loopback, including the local Supabase login.
    await context.route("**/*", route => local.has(new URL(route.request().url()).hostname)
      ? route.continue() : route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(25_000);
    page.setDefaultNavigationTimeout(90_000);
    page.on("pageerror", error => issue(role, error.message));
    const login = await page.goto("/login", { waitUntil: "load" });
    assert.equal(login?.status(), 200);
    await checkWidth(page, role + "/login");
    await page.getByRole("button", { name: new RegExp("demo\\." + role + "@", "i") }).click();
    await page.waitForURL(url => url.pathname === "/dashboard", { waitUntil: "domcontentloaded" });
    const dashboard = page.locator("#campusbridge");
    await dashboard.waitFor();
    const tour = page.getByRole("dialog", { name: "Portal tour" });
    await tour.waitFor();
    await tour.getByRole("button", { name: "Skip", exact: true }).click();
    await page.getByRole("button", { name: "Open menu" }).click();
    const header = page.locator(".portal-header");
    assert.equal(await header.locator('aside[aria-label="CampusBridge"]').count(), 0);
    assert.equal(await header.getByText(/^(Replay tour|My portal)$/i).count(), 0);
    assert.equal(await header.getByRole("combobox", { name: "Language" }).count(), 1);
    const metrics = await page.locator(".student-metrics a").evaluateAll(links => links.map(link => link.getAttribute("href")));
    assert.deepEqual(metrics, role === "student" ? [
      "/dashboard/attendance", "/dashboard/results", "/dashboard/timetable", "/dashboard/fees",
    ] : []);
    const hrefs = await dashboard.locator("a").evaluateAll(links => links.map(link => link.getAttribute("href")));
    assert.deepEqual(hrefs.sort(), cards.map(card => target(role, card).href).sort());
    await checkWidth(page, role + "/dashboard");
    await auditDashboard(page, role);
    if (role === "student") await checkLanguage(page);
    await page.getByRole("button", { name: "Close menu" }).click();
    for (const card of cards) {
      const { href, path, heading } = target(role, card);
      try {
        await dashboard.locator(`a[href="${href}"]`).click();
        await page.waitForURL(url => url.pathname === path, { waitUntil: "domcontentloaded" });
        await page.locator("h1").filter({ hasText: heading ?? headings[card] }).first().waitFor();
        await checkTools(page, role, card);
        await checkWidth(page, role + "/" + card);
        if (await page.locator('[role="alert"]').filter({ hasText: /could not|failed|error/i }).count()) {
          issue(role + "/" + card, "In-page error");
        }
        opened++;
        console.log("Opened", role, path);
      } catch (error) {
        issue(role + "/" + card, error.message);
      }
      if (card !== cards.at(-1)) {
        await page.goto("/dashboard", { waitUntil: "load" });
        await dashboard.waitFor();
      }
    }
  } finally {
    await context.close();
  }
}

const watchdog = setTimeout(() => {
  console.error("CampusBridge smoke test exceeded five minutes.");
  process.exit(1);
}, 300_000);
const browser = await chromium.launch({ executablePath, headless: true, timeout: 20_000 });
try {
  for (const [role, cards] of Object.entries(expected)) {
    try {
      await checkRole(browser, role, cards);
    } catch (error) {
      issue(role, error.message);
    }
  }
} finally {
  await browser.close();
  clearTimeout(watchdog);
}
const total = Object.values(expected).flat().length;
console.log(`CampusBridge · ${opened}/${total} role cards opened at 360px · ${issues.length} failures`);
if (issues.length || opened !== total) process.exitCode = 1;
