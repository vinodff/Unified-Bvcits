// Keep the demo off the hosted project even when .env.local is configured.
const { join } = require("node:path");
const { spawnSync } = require("node:child_process");
const { readFileSync } = require("node:fs");
const { parseEnv } = require("node:util");
const demo = parseEnv(readFileSync(join(__dirname, "app.env"), "utf8"));
if (demo.NEXT_PUBLIC_SUPABASE_URL !== "http://127.0.0.1:54321" ||
    !demo.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || !demo.SUPABASE_SECRET_KEY ||
    demo.NEXT_DIST_DIR !== ".next-build") {
  throw new Error("Expected the isolated local demo configuration.");
}
const result = spawnSync(process.execPath, [
  require.resolve("next/dist/bin/next"), "dev", "--hostname", "127.0.0.1", "--port", "3011",
], { cwd: join(__dirname, "../.."), env: { ...process.env, ...demo }, stdio: "inherit", windowsHide: true });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
