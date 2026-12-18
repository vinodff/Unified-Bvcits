// Next.js calls register() once when a server instance starts. CampusBridge uses
// it to start its background scheduler (scheduled circular publishing, 3-day
// deadline reminders). Node runtime only; set CB_SCHEDULER=off to disable.
//
// The documented `if (NEXT_RUNTIME === "nodejs") await import(...)` shape matters:
// it lets the bundler drop the Node-only code (pg, PGlite) from the Edge build.

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./instrumentation-node");
  }
}
