// This test creates one published sample and its audit history on the local sandbox.
import { chromium } from "playwright-core";
import { existsSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";

const port = Number(process.env.BRIDGE_FLOW_PORT ?? 3011);
assert.ok(Number.isInteger(port) && port > 0 && port <= 65535, "Invalid BRIDGE_FLOW_PORT");
const base = `http://localhost:${port}`;
const executablePath = [process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,process.env.CHROME_PATH,chromium.executablePath(),
  join(process.env.LOCALAPPDATA || "", "ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-win64/chrome-headless-shell.exe"),
  "C:/Program Files/Google/Chrome/Application/chrome.exe"].find(path => path && existsSync(path));
const browser = await chromium.launch({executablePath,headless:true});
async function session(role) {
  const page = await browser.newPage();
  await page.route("**/*",route => ["localhost","127.0.0.1"].includes(new URL(route.request().url()).hostname)
    ? route.continue() : route.abort());
  await page.goto(base + "/login",{waitUntil:"load",timeout:90000});
  await page.waitForFunction(()=>document.querySelector("form")?.dataset.ready==="true");
  await page.getByRole("button",{name:new RegExp("demo\\."+role+"@")}).click();
  await page.waitForURL(base+"/dashboard",{timeout:60000});
  await page.locator("#campusbridge").waitFor();
  console.log(role, "signed in");
  return page;
}
async function post(page, path, data, status=200) {
  const result = await page.request.post(base+"/api/bridge/"+path, {data, maxRedirects:0});
  assert.equal(result.status(),status,path+" expected "+status+", got "+result.status());
  return result.json();
}
async function circulars(page, query="") {
  const res = await page.request.get(base+"/api/bridge/circulars"+query);
  assert.equal(res.status(),200);
  return res.json();
}
async function openCirculars(page, path = "") {
  const url = base+"/dashboard/circulars"+path;
  await page.goto(url);
  assert.equal(page.url(),url);
  await page.getByRole("heading",{level:1}).waitFor();
}
function waitForCircular(page, title) {
  return page.getByRole("article").filter({hasText:title}).waitFor({state:"visible",timeout:30000});
}
try {
  const admin = await session("admin");
  await admin.goto(base+"/dashboard/channels");
  // Email and Telegram can be configured independently. Never publish a sample
  // if only one of them is in sandbox mode.
  await admin.getByRole("heading",{name:"Telegram, email & scheduler"}).waitFor();
  assert.equal(admin.url(),base+"/dashboard/channels");
  assert.match(await admin.locator("h1 + p").innerText(),/^Sandbox mode\. Scheduled circulars appear here without sending messages to Telegram\./,
    "Refusing to run without Telegram sandbox mode");
  assert.match(await admin.locator("#email-heading + p").innerText(),/^Sandbox mode\. Emails are recorded here and not sent\./,
    "Refusing to run without email sandbox mode");
  const student = await session("student");
  const writer = await session("faculty");
  const hod = await session("hod");
  await post(student,"access",{},403);
  await post(hod,"ops",{action:"tick"},403);
  await post(student,"circulars",{action:"request",details:"Should be denied"},403);
  // These are intentionally open before each transition. A reload would mask
  // the bug where only the person making the change saw the new state.
  await openCirculars(student);
  await openCirculars(admin,"/schedule");
  await openCirculars(hod,"/review");
  await hod.bringToFront();
  const start = performance.now();
  const title = "Sample · CSE project showcase " + Date.now().toString(36);
  const request = await post(writer,"circulars",{action:"request",title,
    details:"Third-year CSE students are invited to the project showcase in the seminar hall. Bring your prototype for the demonstration."});
  const latency = performance.now()-start;
  assert.ok(latency<30000);
  const id = request.id;
  assert.equal(request.stage,"pending");
  await waitForCircular(hod,title);
  const isPublished = async () => (await circulars(student)).circulars.some(item => item.id === id);
  assert.equal(await isPublished(),false);
  await post(admin,"circulars",{action:"publish", id,version:1},409);
  await post(writer,"circulars",{action:"approve",id,version:1},403);
  const [draft] = (await circulars(hod,"?id="+id)).history;
  await post(hod,"circulars",{action:"edit",id,version:1,title:draft.title, body:draft.body + "\nVenue confirmed by the department."});
  await admin.bringToFront();
  await post(hod,"circulars",{action:"approve",id,version:2});
  await waitForCircular(admin,title);
  assert.equal(await isPublished(),false);
  await student.bringToFront();
  await post(admin,"circulars",{action:"schedule",id,version:3,publishAt:new Date(Date.now()+4000).toISOString()});
  assert.equal(await isPublished(),false);
  await waitForCircular(student,title);
  assert.equal(await isPublished(),true);
  for (const path of ["/dashboard","/dashboard/announcements"]) {
    await student.goto(base+path);
    assert.equal(student.url(),base+path);
    await student.getByText(title,{exact:true}).first().waitFor({state:"visible",timeout:30000});
  }
  const history = (await circulars(admin,"?id="+id)).history;
  assert.deepEqual(history.map(item=>item.action),["publish","schedule","approve","edit","request"]);
  await admin.goto(base+"/dashboard/channels");
  const delivery = admin.locator("details summary").filter({hasText:title}).filter({hasText:"Sandbox"});
  for (let i = 0; i < 8; i++) {
    await admin.reload();
    if (await delivery.count()) break;
    await wait(1000);
  }
  assert.equal(await delivery.count(),1);
  const preview = await post(admin,"ops",{action:"preview",query:"కళాశాల ఎక్కడ ఉంది?"});
  assert.match(preview.reply,/\p{Script=Telugu}/u);
  assert.match(preview.reply,/https?:\/\//);
  const t0 = performance.now();
  const answer = await post(writer,"ask",{query:"Where is the college located?",lang:"en"});
  const answerTime = performance.now()-t0;
  assert.ok(answer.citations.length && answerTime<5000);
  console.log("Four roles, 403 checks, live queue updates, timed publication, student feeds, sandbox delivery, history and Telugu reply passed.");
  console.log("Draft "+Math.round(latency)+" ms, campus answer "+Math.round(answerTime)+" ms including HTTP and authentication.");
} finally {
  await browser.close();
}
