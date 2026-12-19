// Local alerts, plus an explicit placement-only mode for a hosted portal.
import { parseEnv } from "node:util";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { runQueue, syncReminders } from "../src/backend/bridge/jobs";
import { pollTelegram, telegramLive, usePolling as enableTelegramPolling } from "../src/backend/bridge/telegram";
import { bridgeDb, recordJob } from "../src/backend/bridge/db";
import { istDate } from "../src/backend/opportunities/runs";
import { collectDiscovery } from "../src/backend/opportunities/discover";
import { runOpportunityAgent } from "../src/backend/opportunities/agent";
import { syncStudentMail } from "../src/backend/bridge/notify";
import { deliverMail, emailLive } from "../src/backend/bridge/email";
import { syncPracticePacks } from "../src/backend/placement/practice";

const hostedPlacement = process.argv.includes("--hosted-placement");
const config = hostedPlacement ? process.env : parseEnv(readFileSync(".data/local-supabase/app.env","utf8"));
if (!config.NEXT_PUBLIC_SUPABASE_URL || !config.SUPABASE_SECRET_KEY ||
    (!hostedPlacement && config.NEXT_PUBLIC_SUPABASE_URL !== "http://127.0.0.1:54321")) {
  throw new Error(hostedPlacement ? "Set the same Supabase credentials as the hosted portal." : "Expected local Supabase on port 54321");
}
Object.assign(process.env, config);
const client = createClient(config.NEXT_PUBLIC_SUPABASE_URL,config.SUPABASE_SECRET_KEY,{
  auth:{persistSession:false,autoRefreshToken:false},
});

async function queue() {
  try {
    await runQueue(new Date(), client);
  } catch { console.error("Scheduler tick failed. Retrying in 10 seconds."); }
  if (!process.argv.includes("--once")) setTimeout(queue, 10000);
}

async function placementPractice() {
  try { await syncPracticePacks(client); }
  catch (error) { console.error("Placement practice queue will retry:", error); }
  if (!process.argv.includes("--once")) setTimeout(placementPractice, 15000);
}

async function placementMail() {
  try { await deliverMail(new Date(), undefined, undefined, "placement"); }
  catch (error) { console.error("Placement mail delivery will retry:", error); }
  if (!process.argv.includes("--once")) setTimeout(placementMail, 10000);
}

// A warm restart of the local polling worker should not repeat a completed
// discovery run or change the bot's webhook configuration.
const resume = !hostedPlacement && process.argv.includes("--resume") && !process.argv.includes("--once");
const swept = resume && bridgeDb().prepare("SELECT ran_at FROM bridge_jobs WHERE job='feeds' AND summary='ok'").get();
const savedSweep = swept ? new Date(String(swept.ran_at)) : null;
const afterMorningRun = (time: Date) => (time.getUTCHours() * 60 + time.getUTCMinutes() + 330) % 1440 >= 510;
let lastSweep = savedSweep && afterMorningRun(savedSweep) ? istDate(savedSweep) : "";
async function listings() {
  try {
    const now = new Date();
    if (istDate(now) !== lastSweep) {
      const {count,error} = await client.from("opportunities").select("id",{head:true,count:"exact"})
        .eq("status","verified").is("retired_at",null);
      // 03:00 UTC is 08:30 IST. An empty demo gets its initial import immediately.
      const scheduled = afterMorningRun(now);
      if (!error && (!count || scheduled)) {
        const result = await runOpportunityAgent(client,{
          trigger:scheduled ? "cron" : "manual", collect: time => collectDiscovery(time,{publicOnly:true}),
        });
        if (result.ok && scheduled) lastSweep = istDate(now);
        recordJob("feeds",result.ok ? "ok" : "error",now);
        if (!result.ok) console.error("Opportunity sweep did not verify any listings:", result.warning || "no reason recorded");
        await syncReminders(client);
      }
    }
  } catch (error) {
    console.error("Opportunity sweep failed:", error instanceof Error ? error.message : error);
    recordJob("feeds","error");
  }
  setTimeout(listings, 30*60000);
}

async function reminders() {
  try { await syncReminders(client); }
  catch { console.error("Reminders unavailable. Check the local database."); }
  if (!process.argv.includes("--once")) setTimeout(reminders, 60000);
}

// Match digests and deadline reminders by email, every 10 minutes.
async function studentMail() {
  try {
    const queued = await syncStudentMail(client);
    if (queued) console.log(`Queued ${queued} student email${queued === 1 ? "" : "s"}.`);
  } catch (error) {
    console.error("Student emails paused:", error instanceof Error ? error.message : "error");
  }
  if (!process.argv.includes("--once")) setTimeout(studentMail, 10 * 60000);
}

// The bot answers questions on a local machine without a public webhook.
// Set CAMPUS_TELEGRAM_POLLING=0 when a deployed webhook handles updates instead.
let offset = 0;
async function bot() {
  try {
    offset = await pollTelegram(offset);
  } catch (error) {
    console.error("Telegram polling paused for 15 seconds:", error instanceof Error ? error.message : "error");
    await new Promise(resolve => setTimeout(resolve, 15000));
  }
  if (!process.argv.includes("--once")) setTimeout(bot, 250);
}

if (process.argv.includes("--once")) void placementPractice().then(hostedPlacement ? placementMail : queue);
else {
  void placementPractice();
  if (hostedPlacement) void placementMail();
  else void queue();
}
if (!hostedPlacement) {
  if (resume) {
    setTimeout(reminders, 60_000);
    setTimeout(studentMail, 10 * 60_000);
  } else {
    void reminders();
    void studentMail();
  }
  if (telegramLive() && config.TELEGRAM_BOT_TOKEN && config.CAMPUS_TELEGRAM_POLLING !== "0") {
    (resume ? Promise.resolve() : enableTelegramPolling()).then(() => { console.log("Telegram bot is polling for questions."); void bot(); })
      .catch(error => console.error("Telegram bot unavailable:", error instanceof Error ? error.message : "error"));
  }
  if (!process.argv.includes("--once")) void listings();
}
console.log(emailLive() ? (config.RESEND_API_KEY ? "Email: sending through Resend." :
  "Email: CAMPUS_EMAIL_MODE=live but RESEND_API_KEY is empty, so mail waits in the queue.") :
  "Email: sandbox mode, messages stay in the outbox.");
