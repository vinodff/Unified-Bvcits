#!/usr/bin/env node
// npm run campusbridge [-- --setup-only]
// Only the isolated, loopback Supabase stack may be provisioned by this command.
import { createHmac, randomBytes } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { constants, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const root = fileURLToPath(new URL("../", import.meta.url));
const dir = join(root, ".data/local-supabase");
const localURL = "http://127.0.0.1:54321";
const require = createRequire(import.meta.url);

function keyFor(role, secret) {
  const now = Math.floor(Date.now() / 1000);
  const encode = data => Buffer.from(JSON.stringify(data)).toString("base64url");
  const token = encode({ alg: "HS256", typ: "JWT" }) + "." +
    encode({ role, iss: localURL + "/auth/v1", iat: now, exp: now + 10 * 365 * 86400 });
  return token + "." + createHmac("sha256", secret).update(token).digest("base64url");
}

function configure() {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  for (const name of ["compose.yaml", "roles.sql", "gateway.conf", "demo.cjs"]) {
    const target = join(dir, name);
    if (!existsSync(target)) copyFileSync(join(root, "scripts/local", name), target, constants.COPYFILE_EXCL);
  }
  const env = join(dir, ".env");
  const app = join(dir, "app.env");
  if (existsSync(env) !== existsSync(app)) {
    throw new Error("Incomplete local configuration. Restore the missing .data/local-supabase/.env or app.env file.");
  }
  if (!existsSync(env)) {
    const random = () => randomBytes(32).toString("hex");
    const secret = random();
    const writePrivate = (path, entries) => writeFileSync(path, entries.join("\n") + "\n", { mode: 0o600, flag: "wx" });
    writePrivate(env, [
      "POSTGRES_PASSWORD=" + random(), "AUTH_PASSWORD=" + random(), "REST_PASSWORD=" + random(), "JWT_SECRET=" + secret,
    ]);
    writePrivate(app, [
      "NEXT_PUBLIC_SUPABASE_URL=" + localURL,
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=" + keyFor("anon", secret),
      "SUPABASE_SECRET_KEY=" + keyFor("service_role", secret),
      "NEXT_PUBLIC_DEMO_LOGINS=1", "NEXT_DIST_DIR=.next-build", "MARKETING_STORE=supabase",
    ]);
  }
  const config = parseEnv(readFileSync(app, "utf8"));
  if (config.NEXT_PUBLIC_SUPABASE_URL !== localURL || !config.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      !config.SUPABASE_SECRET_KEY || config.NEXT_DIST_DIR !== ".next-build") {
    throw new Error("Expected the isolated loopback project in .data/local-supabase/app.env.");
  }
  return config;
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: root, stdio: "inherit", windowsHide: true, ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(command + " exited with status " + result.status);
  return result.stdout;
}

function compose(args, options = {}) {
  // Do not let ambient Compose variables override this demo's project or credentials.
  const env = { ...process.env };
  for (const key of ["COMPOSE_PROJECT_NAME", "POSTGRES_PASSWORD", "AUTH_PASSWORD", "REST_PASSWORD", "JWT_SECRET"]) delete env[key];
  return run("docker", ["compose", "--env-file", ".env", "-f", "compose.yaml", ...args], { cwd: dir, env, ...options });
}

function sql(text) {
  return compose(["exec", "-T", "db", "psql", "-U", "postgres", "-d", "postgres", "-X", "-Atq", "-v", "ON_ERROR_STOP=1"],
    { stdio: ["pipe", "pipe", "inherit"], input: text, encoding: "utf8" }).trim();
}

async function ready(path, headers = {}) {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const response = await fetch(localURL + path, { headers, redirect: "error", signal: AbortSignal.timeout(1500) });
      await response.body?.cancel();
      if (response.ok) return;
    } catch { /* Auth and PostgREST may still be starting. */ }
    await delay(1000);
  }
  throw new Error("The local gateway did not become ready for " + path + ". Check Docker Desktop and port 54321.");
}

async function setup() {
  if (!existsSync(join(root, "node_modules"))) {
    // npm supplies the path to its CLI on Windows and Unix. Never run npm ci
    // over an existing installation, as it would first remove node_modules.
    if (!process.env.npm_execpath) throw new Error("Use npm run campusbridge to install dependencies on the first run.");
    run(process.execPath, [process.env.npm_execpath, "ci", "--include=dev", "--no-audit", "--no-fund"]);
  }
  const config = configure();
  compose(["up", "-d", "--no-recreate"]);
  await ready("/auth/v1/health");
  const fresh = sql("select to_regclass('public.profiles') is null;") === "t";
  if (fresh) {
    const files = readdirSync(join(root, "supabase/migrations")).filter(f => /^\d+_[\w-]+\.sql$/.test(f)).sort();
    if (!files.length) throw new Error("No Supabase migrations found.");
    console.log("Applying " + files.length + " migrations to the empty local database.");
    // A failed first installation rolls back the whole schema, so retrying is safe.
    sql(["begin;", ...files.map(file => "\\i /migrations/" + file), "notify pgrst, 'reload schema';", "commit;"].join("\n"));
  } else {
    if (sql("select to_regprocedure('public.publish_placement_practice_pack(uuid, uuid, text[])') is null;") === "t") {
      sql("begin;\n\\i /migrations/0013_placement_practice.sql\nnotify pgrst, 'reload schema';\ncommit;");
    }
    if (sql("select not exists (select from information_schema.columns where table_schema='public' and table_name='campaigns' and column_name='studio_review_version');") === "t") {
      sql("begin;\n\\i /migrations/0014_marketing_studio.sql\nnotify pgrst, 'reload schema';\ncommit;");
    }
  }
  await ready("/rest/v1/profiles?select=id&limit=0", {
    apikey: config.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, Authorization: "Bearer " + config.SUPABASE_SECRET_KEY,
  });
  run(process.execPath, ["scripts/seed-demo.mjs", fresh ? "--seed-local" : "--ensure-local"]);
  return config;
}

function launch(config) {
  if (!existsSync(join(root, "public/mock-interview-room/index.html"))) {
    if (!process.env.npm_execpath) throw new Error("Run npm run interview:build before starting the local portal.");
    run(process.execPath, [process.env.npm_execpath, "run", "interview:build"]);
  }
  const env = {
    ...process.env, ...config, OPENAI_API_KEY: "", GEMINI_API_KEY: "",
    CAMPUS_TELEGRAM_MODE: config.CAMPUS_TELEGRAM_MODE || process.env.CAMPUS_TELEGRAM_MODE || "sandbox",
  };
  const start = args => spawn(process.execPath, args, { cwd: root, env, stdio: "inherit", windowsHide: true });
  const web = start([require.resolve("next/dist/bin/next"), "dev", "--hostname", "127.0.0.1", "--port", "3011"]);
  const worker = start(["--conditions=react-server", "--import", "tsx", "scripts/bridge-worker.ts"]);
  const children = [web, worker];
  function stop(code) {
    if (process.exitCode !== undefined) return;
    process.exitCode = code;
    for (const child of children) if (child.exitCode === null && !child.killed) child.kill();
  }
  for (const child of children) {
    child.on("error", err => { console.error(err.message); stop(1); });
    child.on("exit", code => stop(code ?? 1));
  }
  process.on("SIGINT", () => stop(0));
  process.on("SIGTERM", () => stop(0));
  console.log("CampusBridge demo at http://127.0.0.1:3011/login");
}

try {
  const config = await setup();
  console.log("Local CampusBridge setup complete.");
  if (!process.argv.includes("--setup-only")) launch(config);
} catch (error) {
  console.error("CampusBridge setup failed.", error.message);
  process.exitCode = 1;
}
