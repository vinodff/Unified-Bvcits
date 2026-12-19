// This test creates one published sample and its audit history on the local sandbox.
import { chromium } from "playwright-core";
import { existsSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";

const base = "http://localhost:3011";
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
  await page.waitForURL("**/dashboard",{timeout:60000});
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
try {
  const admin = await session("admin");
  await admin.goto(base+"/dashboard/channels");
  await admin.getByText(/Sandbox mode/).waitFor();
  const student = await session("student");
  const writer = await session("faculty");
  const hod = await session("hod");
  await post(student,"access",{},403);
  await post(hod,"ops",{action:"tick"},403);
  await post(student,"circulars",{action:"request",details:"Should be denied"},403);
  const start = performance.now();
  const title = "Sample · CSE project showcase " + Date.now().toString(36);
  const request = await post(writer,"circulars",{action:"request",title,
    details:"Third-year CSE students are invited to the project showcase in the seminar hall. Bring your prototype for the demonstration."});
  const latency = performance.now()-start;
  assert.ok(latency<30000);
  const id = request.id;
  assert.equal(request.stage,"pending");
  const isPublished = async () => (await circulars(student)).circulars.some(item => item.id === id);
  assert.equal(await isPublished(),false);
  await post(admin,"circulars",{action:"publish", id,version:1},409);
  await post(writer,"circulars",{action:"approve",id,version:1},403);
  const [draft] = (await circulars(hod,"?id="+id)).history;
  await post(hod,"circulars",{action:"edit",id,version:1,title:draft.title, body:draft.body + "\nVenue confirmed by the department."});
  await post(hod,"circulars",{action:"approve",id,version:2});
  await post(admin,"circulars",{action:"schedule",id,version:3,publishAt:new Date(Date.now()+4000).toISOString()});
  assert.equal(await isPublished(),false);
  for (let attempt=0;attempt<22;attempt++) {
    await wait(1000);
    if (await isPublished()) break;
  }
  assert.equal(await isPublished(),true);
  const history = (await circulars(admin,"?id="+id)).history;
  assert.deepEqual(history.map(item=>item.action),["publish","schedule","approve","edit","request"]);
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
  console.log("Four roles, 403 checks, approval, timed publication, sandbox delivery, history and Telugu reply passed.");
  console.log("Draft "+Math.round(latency)+" ms, campus answer "+Math.round(answerTime)+" ms including HTTP and authentication.");
} finally {
  await browser.close();
}
