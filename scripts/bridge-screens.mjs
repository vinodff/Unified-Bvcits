// npm run bridge:screens — R5 on every main screen, not just CampusBridge cards.
// For each role it opens the screens in Telugu and Hindi on a 360 px phone viewport,
// checks the page heading is in the selected script, that nothing scrolls sideways,
// and that axe finds no critical accessibility violations.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
import axe from "axe-core";

const base = new URL(process.env.BRIDGE_BASE_URL || "http://localhost:3011");
const local = new Set(["localhost", "127.0.0.1", "[::1]"]);
assert(local.has(base.hostname), "Requires the local demo server.");
const executablePath = [process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, process.env.CHROME_PATH, chromium.executablePath(),
  join(process.env.LOCALAPPDATA || "", "ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-win64/chrome-headless-shell.exe"),
  "C:/Program Files/Google/Chrome/Application/chrome.exe"].find(path => path && existsSync(path));

const common = ["/dashboard", "/dashboard/announcements", "/dashboard/opportunities", "/dashboard/profile"];
const screens = {
  student: [...common, "/dashboard/attendance", "/dashboard/timetable", "/dashboard/results", "/dashboard/fees", "/dashboard/resume",
    "/placement-portal", "/placement-portal/exams"],
  faculty: [...common, "/dashboard/classes", "/dashboard/certificates", "/placement-portal/review"],
  hod: [...common, "/dashboard/classes"],
  admin: [...common, "/dashboard/opportunities/agent", "/dashboard/academics", "/dashboard/enquiries",
    "/dashboard/insights", "/dashboard/users", "/dashboard/certificates", "/admin/results",
    "/placement-portal/admin", "/placement-portal/review", "/placement-portal/analytics"],
};
const scripts = { te: /\p{Script=Telugu}/u, hi: /\p{Script=Devanagari}/u };
const issues = [];
let checked = 0;

async function signIn(context, role) {
  const page = await context.newPage();
  page.setDefaultTimeout(25_000);
  page.setDefaultNavigationTimeout(90_000);
  await page.goto("/login", { waitUntil: "load" });
  await page.waitForFunction(() => document.querySelector("form")?.dataset.ready === "true");
  await page.getByRole("button", { name: new RegExp("demo\\." + role + "@", "i") }).click();
  await page.waitForURL(url => url.pathname === "/dashboard", { waitUntil: "domcontentloaded" });
  return page;
}

async function check(page, role, path, lang) {
  const label = `${role} ${lang} ${path}`;
  await page.goto(path, { waitUntil: "load" });
  const heading = page.locator("main h1").first();
  await heading.waitFor();
  const text = await heading.innerText();
  if (!scripts[lang].test(text)) issues.push(`${label} — heading "${text}" is not translated`);
  const width = await page.evaluate(() => ({ content: document.documentElement.scrollWidth, screen: window.innerWidth }));
  if (width.content > width.screen + 1) issues.push(`${label} — ${width.content}px wide at ${width.screen}px`);
  await page.addScriptTag({ content: axe.source });
  const critical = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] }))
    .violations.filter(v => v.impact === "critical").map(v => `${v.id} × ${v.nodes.length} (${v.nodes[0]?.target.join(" ")})`));
  for (const v of critical) issues.push(`${label} — axe ${v}`);
  checked++;
}

// A fresh browser per role releases memory between roles. On a laptop that is also running
// Docker and the dev server, one long-lived headless browser can crash part way through.
// BRIDGE_SCREENS_ROLES=hod,admin limits the run to some roles.
const only = new Set((process.env.BRIDGE_SCREENS_ROLES || "").split(",").map(role => role.trim()).filter(Boolean));
for (const [role, paths] of Object.entries(screens)) {
  if (only.size && !only.has(role)) continue;
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const context = await browser.newContext({ baseURL: base.origin, viewport: { width: 360, height: 800 }, reducedMotion: "reduce" });
    await context.route("**/*", route => local.has(new URL(route.request().url()).hostname) ? route.continue() : route.abort());
    const page = await signIn(context, role);
    for (const lang of ["te", "hi"]) {
      await context.addCookies([{ name: "campus_lang", value: lang, url: base.origin }]);
      for (const path of paths) {
        try { await check(page, role, path, lang); } catch (error) { issues.push(`${role} ${lang} ${path} — ${error.message.split("\n")[0]}`); }
      }
    }
    console.log(`${role} · ${paths.length} screens in Telugu and Hindi`);
  } catch (error) {
    issues.push(`${role} — ${error.message.split("\n")[0]}`);
  } finally {
    await browser.close();
  }
}
for (const line of issues) console.error("FAIL", line);
console.log(`Main screens · ${checked} checks at 360px · ${issues.length} issues`);
if (issues.length) process.exitCode = 1;
