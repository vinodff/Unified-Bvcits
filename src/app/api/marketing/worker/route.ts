// Audit log (spec Section 24) + worker tick (spec Section 29).

import { NextRequest, NextResponse } from "next/server";
import { store } from "@/backend/marketing/storage";
import { runDueJobs } from "@/backend/marketing/queue";
import { guard } from "@/backend/marketing/api-guard";
import { isDevMode } from "@/backend/marketing/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const denied = await guard();
  if (denied) return denied;
  const { searchParams } = new URL(req.url);
  const limit = Number(searchParams.get("limit") ?? 200);
  if (!Number.isInteger(limit) || limit < 1 || limit > 500) {
    return NextResponse.json({ error: "Invalid limit" }, {status: 400});
  }
  return NextResponse.json({ audit: await store.listAudit(limit) });
}

/**
 * Worker tick — callable via cron/vercel.json. Protected by an optional
 * MARKETING_WORKER_SECRET; in DEV MODE it runs without a secret but only
 * processes due, preflight-validated jobs (never skips approval checks).
 */
export async function POST(req: NextRequest) {
  const secret = process.env.MARKETING_WORKER_SECRET;
  if (secret && req.headers.get("x-worker-secret") !== secret) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  if (!secret && !isDevMode()) {
    return NextResponse.json({ error: "set MARKETING_WORKER_SECRET in production" }, { status: 403 });
  }
  if (!secret) {
    const denied = await guard();
    if (denied) return denied;
  }
  const result = await runDueJobs(store);
  return NextResponse.json({ ok: true, ...result });
}