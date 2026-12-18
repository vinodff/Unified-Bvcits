// npm run cb:feeds — pull every opportunity feed into a THROWAWAY in-memory database
// and print what each one returned. Use it to check, on a machine with internet,
// that Unstop / Devpost / your RSS feeds / the curated sheet are all parsing.
// It never touches the app's real database.

import { createDb } from "../src/backend/campusbridge/db";
import { runFeeds } from "../src/backend/campusbridge/opportunities/ingest";

async function main() {
  const db = await createDb({ dataDir: "memory://", seed: false });
  const runs = await runFeeds(db);
  for (const r of runs) {
    const tag = r.status === "ok" ? "OK  " : r.status === "disabled" ? "OFF " : "FAIL";
    console.log(`${tag} ${r.label.padEnd(46)} fetched ${String(r.fetched).padStart(3)}  stored ${String(r.upserted).padStart(3)}${r.error ? `  error: ${r.error}` : ""}`);
  }
  const sample = await db.query<{ source: string; title: string; deadline: string | null }>(
    "select source, title, deadline::text as deadline from cb_opportunities order by fetched_at desc limit 8",
  );
  console.log("\nA few of the stored listings:");
  for (const s of sample) console.log(`  [${s.source}] ${s.title}${s.deadline ? ` (deadline ${s.deadline})` : ""}`);
  const live = runs.filter((r) => r.status === "ok").length;
  console.log(`\n${live} feed(s) working. The spec needs at least 3.`);
  await db.close();
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
