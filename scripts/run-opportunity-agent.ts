// One-shot scheduler entry point. Never pass database keys on the command line.
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { runOpportunityAgent } from "../src/backend/opportunities/agent";
import { collectDiscovery } from "../src/backend/opportunities/discover";

const read = (path: string) => parseEnv(readFileSync(path, "utf8"));
const primary = read(".env.local");
for (const key of ["OPENAI_API_KEY", "OPENAI_BASE_URL", "OPENAI_MODEL", "GEMINI_API_KEY"]) {
  if (primary[key]) process.env[key] = primary[key];
}

// Only the public listings are shared. Separate clients, user tables and run IDs.
let scan: ReturnType<typeof collectDiscovery> | undefined;
const collect = (now: Date) => scan ??= collectDiscovery(now);

async function run(target: "primary" | "demo") {
  const config = target === "primary" ? primary : read(".data/local-supabase/app.env");
  const url = config.NEXT_PUBLIC_SUPABASE_URL;
  const secret = config.SUPABASE_SECRET_KEY;
  if (!url || !secret) throw new Error("Missing Supabase configuration.");
  if (target === "demo" && url !== "http://127.0.0.1:54321") {
    throw new Error("Expected the isolated local Supabase demo.");
  }
  const client = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const result = await runOpportunityAgent(client, {
    trigger: "cron", force: process.argv.includes("--force"), collect,
  });
  if (result.reused) {
    console.log(target, "Already scheduled today", result.run.status, result.run.verified, "verified");
    return;
  }
  console.log(target, {
    verified: result.discovery?.verified, sources: result.discovery?.sources,
    rechecked: result.rechecked, retired: result.retired, warning: result.warning,
  });
  if (!result.ok || !result.discovery?.verified) process.exitCode = 1;
}

const targets: ("primary" | "demo")[] = ["primary"];
if (process.argv.includes("--include-demo")) targets.push("demo");
for (const target of targets) {
  run(target).catch((error: Error) => {
    console.error(target, error.message);
    process.exitCode = 1;
  });
}
