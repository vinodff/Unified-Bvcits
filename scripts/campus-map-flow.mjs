// Run against the local portal with node scripts/campus-map-flow.mjs.
// Use isolated browser contexts, synthetic locations and no external network.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";

const port = Number(process.env.BRIDGE_FLOW_PORT ?? 3011);
assert.ok(Number.isInteger(port) && port > 0 && port <= 65535, "Invalid BRIDGE_FLOW_PORT");
const base = `http://localhost:${port}`;
const executablePath = [
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, process.env.CHROME_PATH, chromium.executablePath(),
  join(process.env.LOCALAPPDATA ?? "", "ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-win64/chrome-headless-shell.exe"),
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
].find(path => path && existsSync(path));
const browser = await chromium.launch({
  executablePath, headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const statue = { latitude: 16.55567, longitude: 81.98021, accuracy: 6 };
const errors = [];

async function openMap(query = "", { denied = false, flat = false, lang = "en" } = {}) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 }, reducedMotion: "reduce",
    serviceWorkers: "block", geolocation: statue,
  });
  await context.addCookies([{ name: "campus_lang", value: lang, url: base }]);
  await context.grantPermissions(denied ? [] : ["geolocation"], { origin: base });
  await context.route("**/*", route => new URL(route.request().url()).origin === base
    ? route.continue() : route.abort());
  await context.routeWebSocket("**/*", socket => {
    if (new URL(socket.url()).origin === `ws://localhost:${port}`) socket.connectToServer();
    else socket.close();
  });
  const page = await context.newPage();
  page.on("pageerror", error => errors.push(error.message));
  if (flat) await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === "webgl2" && this.id === "map" ? null : original.call(this, type, ...args);
    };
  });
  await page.goto(base + "/campus-map" + query, { waitUntil: "domcontentloaded", timeout: 90_000 });
  const scene = page.locator("#campus-scene");
  await scene.locator("#query").waitFor({ timeout: 60_000 });
  await scene.locator("#loading").waitFor({ state: "hidden", timeout: 60_000 });
  return { context, page, scene };
}

async function checkRoute(scene, origin) {
  await scene.getByRole("heading", { name: "CSE Block" }).waitFor();
  await scene.locator(`#origin option[value="${origin}"]:checked`).waitFor({ state: "attached" });
  await scene.locator('#line polyline[points]:not([points=""])').first().waitFor({ state: "attached" });
  assert.ok(await scene.locator("#line").isVisible(), "Walking route is hidden");
}

async function landmarksAndChat() {
  const { context, page, scene } = await openMap();
  const query = scene.locator("#query");
  await query.fill("CSC");
  await query.press("Enter");
  await scene.locator("#origin").selectOption("gate");
  await checkRoute(scene, "gate");
  if (await scene.locator("#three").isEnabled()) {
    await scene.locator("#preview").click();
    await scene.locator("#seek").press("End");
    await page.keyboard.press("Escape");
    await checkRoute(scene, "gate");
    console.log("3D walk and return passed");
  } else console.log("WebGL unavailable, skipped 3D preview");
  for (const [width, height] of [[390, 844], [320, 640]]) {
    await page.setViewportSize({ width, height });
    await scene.locator("#origin").selectOption("statue");
    await checkRoute(scene, "statue");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      `Horizontal overflow at ${width}px`);
    await scene.locator("#fromgps").click({ trial: true });
  }
  await scene.locator("#close").click();
  await page.locator("#ask-map").click();
  const assistant = page.getByRole("dialog", { name: "BVCITS campus assistant" });
  await assistant.getByRole("textbox").fill("Where is CSC?");
  // The 3D walk can take longer than the map's 30-second freshness limit on
  // software WebGL. Supply a fresh simulated position when asking for a route.
  await context.setGeolocation(statue);
  await assistant.getByRole("button", { name: "Send", exact: true }).click();
  await assistant.waitFor({ state: "hidden" });
  await checkRoute(scene, "gps");
  await scene.locator("#you").waitFor();
  await context.close();
  console.log("CSC search, landmark routes, mobile layouts and assistant passed");
}

async function gpsAndFallback() {
  const { context, scene } = await openMap("?to=cse&from=gps");
  await context.setGeolocation(statue);
  await checkRoute(scene, "gps");
  await scene.locator("#you").waitFor();
  await context.setGeolocation({ latitude: 16.561, longitude: 81.987, accuracy: 10 });
  await scene.locator("#steps-panel").getByText(/outside campus/i).waitFor();
  await scene.locator("#you").waitFor({ state: "hidden" });
  await scene.getByRole("link", { name: /Google Maps to the Main Gate/i }).waitFor();
  await scene.locator("#origin").selectOption("admin");
  await checkRoute(scene, "admin");
  await context.close();
  console.log("GPS route and off-campus fallback passed");
}

async function noPermissionOrWebGL() {
  const { context, scene } = await openMap("?to=cse&from=gate", { denied: true, flat: true });
  await checkRoute(scene, "gate");
  assert.equal(await scene.locator("#two").getAttribute("aria-pressed"), "true");
  await scene.locator("#fromgps").click();
  await scene.getByText(/permission denied/i).waitFor();
  await scene.locator("#origin").selectOption("admin");
  await checkRoute(scene, "admin");
  await scene.locator("#steps").click();
  assert.equal(await scene.locator("#steps-panel li").last().innerText(), "CSE Block");
  assert.ok(await scene.locator("#you").isHidden());
  assert.ok(await scene.locator("#preview").isHidden());
  await context.close();
  console.log("2D fallback, denied permission and manual directions passed");
}

async function translatedDirections() {
  for (const [lang, script] of [["te", /\p{Script=Telugu}/u], ["hi", /\p{Script=Devanagari}/u]]) {
    const { context, page, scene } = await openMap("?to=cse&from=gate", { flat: true, lang });
    await page.setViewportSize({ width: 360, height: 800 });
    await scene.locator("#origin option[value=gate]:checked").waitFor({ state: "attached" });
    await scene.locator("#steps").click();
    assert.match(await scene.locator("#steps").innerText(), script);
    assert.match(await scene.locator("#steps-panel ol li").first().innerText(), script);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360);
    await context.close();
  }
  console.log("Telugu and Hindi walking instructions fit at 360 px");
}

try {
  await landmarksAndChat();
  await gpsAndFallback();
  await noPermissionOrWebGL();
  await translatedDirections();
  assert.deepEqual(errors, [], "Unexpected browser errors");
} finally {
  await browser.close();
}
