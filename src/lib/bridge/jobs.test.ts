import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { bridgeDb, enqueue, setRoute, transaction, withinLimit } from "./db";
import { reminderText, replaceReminders, runQueue, syncReminders } from "./jobs";
import { authorizedBot, botReply, deliverDue, handleUpdate, pollTelegram } from "./telegram";
import type { SupabaseClient } from "@supabase/supabase-js";
vi.mock("server-only",()=>({}));

const now = new Date("2026-04-30T18:30:00.000Z");
const first = {id:"a",title:"Campus",organization:"Employer",kind:"internship",deadline:"2026-05-04",
  apply_url:"https://jobs.lever.co/web/1", status:"verified"};

beforeEach(()=>{
  vi.stubEnv("CAMPUS_TELEGRAM_MODE","sandbox");
  vi.stubGlobal("fetch",vi.fn().mockRejectedValue(new Error("Unexpected network")));
  bridgeDb().exec("DELETE FROM bridge_outbox; DELETE FROM bridge_routes; DELETE FROM bridge_limits; DELETE FROM bridge_alerts;");
});
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});

it("uses Indian dates, removes closed links and deduplicates deadline reminders",()=>{
  const rows = [first,first,{...first,id:"b",deadline:"2026-05-01"},
    {...first,id:"c",deadline:"2026-05-05"},{...first,id:"d",deadline:"2026-04-30"},
    {...first,id:"e",status:"pending"},{...first,id:"f",retired_at:"2026-05-01"},
    {...first,id:"g",last_check_result:"gone"},{...first,id:"h",apply_url:"https://example.org"},
    {...first,id:"i",signals:["Registration cutoff: "+now.toISOString()]}];
  expect(replaceReminders(rows,now)).toBe(2);
  expect(replaceReminders(rows,now)).toBe(2);
  expect(replaceReminders([first],now)).toBe(1);
  expect(bridgeDb().prepare("SELECT id FROM bridge_alerts").all()).toEqual([{id:"a"}]);
});
it("preserves reminders during an outage",async()=>{
  const request = {select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),is:vi.fn().mockReturnThis(),
    gte:vi.fn().mockReturnThis(),lte:vi.fn().mockReturnThis(),order:vi.fn().mockReturnThis(),range:vi.fn().mockReturnThis(),
    abortSignal:vi.fn().mockResolvedValueOnce({data:[first]}).mockResolvedValueOnce({error:true})};
  const fake = {from:()=>request} as unknown as SupabaseClient;
  await expect(syncReminders(fake,now)).resolves.toBe(1);
  await expect(syncReminders(fake,now)).rejects.toThrow();
  expect(bridgeDb().prepare("SELECT count(*) AS n FROM bridge_alerts").get()?.n).toBe(1);
});
it("never sends a queued sandbox publication to Telegram after a configuration change",async()=>{
  setRoute("notice","CSE");
  enqueue("notice","Sandbox notice");
  enqueue("notice","Duplicate");
  vi.stubEnv("CAMPUS_TELEGRAM_MODE","live");
  expect(await deliverDue()).toBe(0);
  expect(fetch).not.toHaveBeenCalled();
  vi.stubEnv("CAMPUS_TELEGRAM_MODE","sandbox");
  expect(await runQueue()).toEqual({published:0,delivered:1,mailed:0,queuedMail:0});
  expect(await deliverDue()).toBe(0);
  expect(fetch).not.toHaveBeenCalled();
});
it("retries a failed delivery only in live mode and only to the designated department",async()=>{
  vi.stubEnv("CAMPUS_TELEGRAM_MODE","live");
  vi.stubEnv("TELEGRAM_CHAT_ID_CIVIL","civil-testing");
  vi.stubEnv("TELEGRAM_BOT_TOKEN","mock-only");
  setRoute("live","Civil");
  enqueue("live","Test notice");
  expect(await deliverDue(now)).toBe(0);
  expect(await deliverDue(now)).toBe(0);
  expect(fetch).toHaveBeenCalledTimes(1);
  vi.stubEnv("CAMPUS_TELEGRAM_MODE","sandbox");
  expect(await deliverDue(new Date(now.getTime()+60000))).toBe(0);
  vi.stubEnv("CAMPUS_TELEGRAM_MODE","live");
  vi.mocked(fetch).mockResolvedValueOnce(Response.json({ok:true}));
  expect(await deliverDue(new Date(now.getTime()+60000))).toBe(1);
  expect(JSON.parse(String(vi.mocked(fetch).mock.calls[1][1]?.body))).toEqual({chat_id:"civil-testing",text:"Test notice"});
});
it("requires a webhook secret, limits a private chat and ignores duplicate updates",()=>{
  const secret = "x".repeat(32);
  vi.stubEnv("TELEGRAM_WEBHOOK_SECRET",secret);
  expect(authorizedBot(secret)).toBe(false);
  vi.stubEnv("CAMPUS_TELEGRAM_MODE","live");
  expect(authorizedBot("wrong")).toBe(false);
  expect(authorizedBot(secret)).toBe(true);
  const update={update_id:1,message:{chat:{id:42,type:"private"},text:"బీటెక్ ఫీజు ఎంత?"}};
  expect(handleUpdate(update)).toMatchObject({method:"sendMessage",chat_id:42,text:expect.stringMatching(/\p{Script=Telugu}/u)});
  expect(handleUpdate(update)).toEqual({});
  expect(handleUpdate({})).toEqual({});
  for(let i=0;i<13;i++) handleUpdate({...update,update_id:i+2});
  expect(()=>handleUpdate(update)).toThrow(expect.objectContaining({status:429}));
  expect(botReply("/start")).toContain("BVCITS");
  expect(()=>botReply("")).toThrow();
});
it("rolls back failed writes and resets limits after a minute",()=>{
  expect(()=>transaction(()=>{ enqueue("fail","rollback");throw new Error("abort"); })).toThrow();
  expect(bridgeDb().prepare("SELECT key FROM bridge_outbox").all()).toEqual([]);
  expect(withinLimit("test",1,100)).toBe(true);
  expect(withinLimit("test",1,101)).toBe(false);
  expect(withinLimit("test",1,60100)).toBe(true);
});

it("sends each 3-day deadline reminder once, to the students channel",async()=>{
  const rows = [first,{...first,id:"b",deadline:"2026-05-01"}];
  expect(replaceReminders(rows,now)).toBe(2);
  expect(replaceReminders(rows,now)).toBe(2);
  const queued = bridgeDb().prepare("SELECT o.key,o.message,r.department FROM bridge_outbox o JOIN bridge_routes r ON r.key=o.key ORDER BY o.key").all();
  expect(queued.map(row=>row.key)).toEqual(["reminder:a:2026-05-04","reminder:b:2026-05-01"]);
  expect(queued.every(row=>row.department==="ALL")).toBe(true);
  expect(String(queued[0].message)).toContain("Deadline in 3 days (2026-05-04): Campus · Employer");
  expect(String(queued[1].message)).toMatch(/today[\s\S]*ఈరోజు[\s\S]*Apply: https:\/\/jobs\.lever\.co\/web\/1/);
  expect(reminderText("T","O","2026-05-02","https://x.test",now)).toContain("tomorrow");
  vi.stubEnv("CAMPUS_TELEGRAM_MODE","live");
  vi.stubEnv("TELEGRAM_BOT_TOKEN","mock-only");
  vi.stubEnv("TELEGRAM_CHAT_ID","@campus");
  expect(await deliverDue(now)).toBe(0); // queued in sandbox mode, so never upgraded to live delivery
});
it("routes college-wide reminders to the main channel in live mode",async()=>{
  vi.stubEnv("CAMPUS_TELEGRAM_MODE","live");
  vi.stubEnv("TELEGRAM_BOT_TOKEN","mock-only");
  vi.stubEnv("TELEGRAM_CHAT_ID","@campus");
  replaceReminders([first],now);
  vi.mocked(fetch).mockResolvedValueOnce(Response.json({ok:true}));
  expect(await deliverDue(now)).toBe(1);
  expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)).chat_id).toBe("@campus");
});
it("answers Telegram questions by long polling when no webhook can reach the machine",async()=>{
  vi.stubEnv("CAMPUS_TELEGRAM_MODE","live");
  vi.stubEnv("CAMPUS_PUBLIC_URL","http://localhost:3011");
  vi.stubEnv("TELEGRAM_BOT_TOKEN","mock-only");
  vi.mocked(fetch)
    .mockResolvedValueOnce(Response.json({ok:true,result:[
      {update_id:7,message:{chat:{id:42,type:"private"},text:"MCA fees"}},
      {update_id:8,message:{chat:{id:43,type:"group"},text:"ignored"}},
    ]}))
    .mockResolvedValueOnce(Response.json({ok:true,result:{}}));
  expect(await pollTelegram(0,1)).toBe(9);
  const [poll, send] = vi.mocked(fetch).mock.calls;
  expect(String(poll[0])).toMatch(/\/getUpdates$/);
  expect(String(send[0])).toMatch(/\/sendMessage$/);
  const reply = JSON.parse(String(send[1]?.body));
  expect(reply.chat_id).toBe(42);
  expect(reply.text).toContain("MCA");
  expect(reply.text).toContain("https://bvcits.edu.in/admissions/");
  expect(reply.text).not.toContain("localhost");
  expect(vi.mocked(fetch)).toHaveBeenCalledTimes(2);
  vi.stubEnv("CAMPUS_TELEGRAM_MODE","sandbox");
  expect(await pollTelegram(9)).toBe(9);
});

it("links the public portal or the original report from Telegram", () => {
  vi.stubEnv("CAMPUS_PUBLIC_URL", "https://portal.example.edu");
  expect(botReply("MCA fees")).toContain("https://portal.example.edu/campus-records#fees");
  expect(botReply("How many laboratories are there?")).toContain("Infrastructure-Data.pdf#page=2");
});
