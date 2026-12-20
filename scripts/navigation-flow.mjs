// Isolated login and navigation checks against the local demo only.
import { chromium } from "playwright-core";
import { existsSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";


const port = Number(process.env.BRIDGE_FLOW_PORT ?? 3011);
assert.ok(Number.isInteger(port) && port > 0 && port <= 65535, "Invalid BRIDGE_FLOW_PORT");
const base = `http://localhost:${port}`;
const executablePath = [process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,process.env.CHROME_PATH,chromium.executablePath(),
  join(process.env.LOCALAPPDATA || "", "ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-win64/chrome-headless-shell.exe"),
  "C:/Program Files/Google/Chrome/Application/chrome.exe"].find(path => path && existsSync(path));
const browser = await chromium.launch({executablePath,headless:true});

const errors = [];
async function openLocal() {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  page.setDefaultTimeout(45_000);
  await page.route("**/*", route => {
    const origin = new URL(route.request().url()).origin;
    return [base, "http://127.0.0.1:54321"].includes(origin) ? route.continue() : route.abort();
  });
  page.on("pageerror", e => errors.push(e.message.slice(0, 120)));
  return page;
}
async function visit(page, path) {
  const response = await page.goto(base + path, { waitUntil:"domcontentloaded", timeout:90_000 });
  assert.ok(response?.ok(), path + " status " + response?.status());
}
async function signIn(page, role, path) {
  await page.locator('form[data-ready="true"]').waitFor();
  await page.getByRole("button", { name: new RegExp("demo\\."+role+"@") }).click();
  await page.waitForURL(base + path, {timeout:90_000});
  await page.locator("nav[aria-label=Dashboard]").waitFor();
  if (path === "/dashboard") {
    await page.getByRole("dialog", { name: "Portal tour" }).getByRole("button", { name: "Skip", exact: true }).click();
  }
}
async function authFlow() {
  const page = await openLocal();
  await visit(page, "/");
  const signInLink = page.getByRole("banner").getByRole("link", { name: "Sign in", exact: true });
  assert.equal(await signInLink.getAttribute("href"), "/login");
  await page.setViewportSize({ width: 360, height: 800 });
  await page.getByRole("button", { name: "Open menu" }).click();
  const drawer = page.getByRole("navigation", { name: "Mobile navigation" });
  assert.equal(await drawer.getByRole("link", { name: "Sign in", exact: true }).getAttribute("href"), "/login");
  await page.getByRole("button", { name: "Close menu" }).click();
  await page.setViewportSize({ width: 1280, height: 800 });
  const path = "/dashboard/opportunities?kind=job&sort=match";
  await visit(page, path);
  const login = new URL(page.url());
  assert.equal(login.pathname, "/login");
  assert.deepEqual([...login.searchParams], [["next",path]]);
  await page.locator('a[href^="/signup"]').click();
  await page.waitForURL("**/signup**");
  assert.equal(new URL(page.url()).searchParams.get("next"),path);
  assert.equal(await page.locator("form").getAttribute("method"),"post");
  await page.locator('a[href^="/login"]').click();
  await page.waitForURL("**/login**");
  await signIn(page, "student", path);
  await visit(page, "/");
  const dashboardLink = page.getByRole("banner").getByRole("link", { name: "Dashboard", exact: true });
  await dashboardLink.waitFor();
  assert.equal(await dashboardLink.getAttribute("href"), "/dashboard");
  console.log("Student login preserved the requested filters");
  await visit(page, "/login?next=" + encodeURIComponent("/dashboard/announcements?feed=all"));
  assert.equal(page.url(), base + "/dashboard/announcements?feed=all");
  await visit(page, "/dashboard/users");
  await page.getByText(/Access restricted for your role/).waitFor();
  assert.equal(page.url(), base+"/dashboard?denied=1");
  await page.getByRole("dialog", { name: "Portal tour" }).getByRole("button", { name: "Skip", exact: true }).click();
  console.log("Signed-in redirect and blocked admin page passed");
  const ask = page.locator('a[href="/dashboard?assistant=1"]').first();
  await ask.click();
  const assistant = page.getByRole("dialog", { name: "BVCITS campus assistant" });
  await assistant.waitFor();
  assert.equal(await assistant.getAttribute("lang"), "en");
  await assistant.getByRole("textbox", { name: "Message" }).waitFor();
  await page.keyboard.press("Escape");
  await assistant.waitFor({state:"hidden"});
  assert.equal((await (await page.request.get(base + "/api/marketing/auth/login")).json()).ok, false);
  await page.getByRole("button",{name:"Sign out",exact:true}).click();
  await page.waitForURL(base + "/", {timeout:90_000});
  await signInLink.waitFor();
  await visit(page,"/dashboard");
  assert.equal(new URL(page.url()).pathname,"/login");
  await signIn(page,"admin","/dashboard");
  const panels = page.locator(".portal-main");
  for (const width of [1024, 1152, 1473]) {
    await page.setViewportSize({ width, height: 800 });
    const issue = await panels.evaluateAll(items => items.some(item =>
      getComputedStyle(item).whiteSpace !== "nowrap" || item.scrollWidth > item.clientWidth + 1));
    assert.equal(issue, false, "Portal labels should fit at " + width);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  }
  await visit(page, "/dashboard/users");
  assert.equal(page.url(), base + "/dashboard/users");
  await page.context().close();
  console.log("Homepage account links, desktop labels, protected links, logout and switching roles passed");
}
async function roles() {
  for (const role of ["parent","faculty","hod"]) {
    const page = await openLocal();
    await visit(page, "/login");
    await signIn(page,role,"/dashboard");
    const nav = page.locator("nav[aria-label=Dashboard]");
    assert.equal(await nav.locator('a[href="/campus-map"]').count(),1);
    assert.equal(await nav.locator('a[href="/dashboard/users"]').count(),0);
    assert.equal(await nav.locator('a[href="/dashboard/circulars/create"]').count(), Number(role === "hod"));
    assert.equal(await nav.locator('a[href="/dashboard/circulars/request"]').count(), Number(role === "faculty"));
    if (role === "hod") await hodTools(page, nav);
    await nav.locator('a[href="/dashboard/announcements"]').click();
    await page.waitForURL(base + "/dashboard/announcements");
    await page.context().close();
    console.log(role, "login and dashboard links passed");
  }
}
async function hodTools(page, nav) {
  const menu = page.getByRole("button", { name: "Open menu" });
  await page.setViewportSize({ width: 360, height: 800 });
  await menu.click();
  await nav.getByRole("button", { name: "Academics" }).click();
  const careers = nav.getByRole("button", { name: "Careers" });
  await careers.click();
  assert.equal(await careers.getAttribute("aria-expanded"), "true");
  await page.keyboard.press("Escape");
  assert.ok(await careers.evaluate(el => document.activeElement === el));
  await nav.getByRole("button", { name: "Circulars" }).click();
  await nav.getByRole("link", { name: "Create circular" }).click();
  const root = "/dashboard/circulars";
  await page.waitForURL(base + root + "/create");
  await menu.waitFor();
  const form = page.locator('form[data-circular-action=create]');
  const title = "Workshop reminder";
  const body = "Please register at the department office.";
  await form.getByLabel("Subject").fill(title);
  await form.getByLabel("Circular text").fill(body);
  // Intercept the submission so this browser test never adds a real circular.
  const submissions = [];
  await page.route("**/api/bridge/circulars", route => {
    submissions.push(route.request().postDataJSON());
    return route.fulfill({ status: 403, json: { error: "Test submission blocked" } });
  });
  await form.getByRole("button", { name:"Preview circular" }).click();
  await form.getByRole("heading", { name:title }).waitFor();
  assert.equal(submissions.length,0);
  await form.getByRole("button", { name:"Back to editing" }).click();
  assert.equal(await form.getByLabel("Circular text").inputValue(),body);
  await form.getByRole("button", { name:"Preview circular" }).click();
  await form.getByRole("button", { name:"Send to admin for publication" }).click();
  await form.getByRole("alert").waitFor();
  assert.deepEqual(submissions,[{action:"create",title,body}]);
  const tools = page.getByRole("navigation", { name:"Circular tools" });
  await tools.getByRole("link", { name:"History" }).click();
  await page.waitForURL(base + root + "/history");
  const search = page.getByRole("searchbox");
  if (await search.count()) {
    await search.fill("no-record-should-match-this-9ad95");
    await page.getByRole("button", { name:"Clear filters" }).click();
    assert.equal(await search.inputValue(),"");
  }
  await tools.getByRole("link", { name:"Published" }).click();
  await page.waitForURL(base + root);
  assert.equal(await page.getByText("Circulars in progress").count(),0);
  await tools.getByRole("link", { name:"Staff requests" }).click();
  await page.waitForURL(base + root + "/review");
  await page.setViewportSize({ width:1280, height:800 });
  await nav.waitFor();
  console.log("HOD mobile menu, preview, intercepted submission and separate circular views passed");
}
async function menus() {
  const page = await openLocal();
  await page.setViewportSize({width:1100,height:820});
  await visit(page,"/students");
  await page.getByRole("button",{ name:"Open menu" }).click();
  const panel = page.getByRole("navigation",{name:"Mobile navigation"});
  await panel.waitFor();
  await page.keyboard.press("Shift+Tab");
  assert.ok(await panel.evaluate(menu => menu.contains(document.activeElement)), "Menu lost focus");
  await panel.getByRole("button",{name:"About",exact:true}).click();
  await panel.getByRole("link",{name:"3D Campus Map"}).click();
  await page.waitForURL(base + "/campus-map");
  await page.locator("#campus-scene #query").waitFor();
  await page.locator("#back-map").click();
  await page.waitForURL(base + "/students");
  await page.context().close();
  console.log("Tablet menu, map and return passed");
}
try {
  await authFlow();
  await roles();
  await menus();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
