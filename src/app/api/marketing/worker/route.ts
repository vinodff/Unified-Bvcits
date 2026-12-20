// Audit log (spec Section 24) + worker tick (spec Section 29).

import { NextRequest, NextResponse } from "next/server";
import { store } from "@/backend/marketing/storage";
import { runDueJobs } from "@/backend/marketing/queue";
import { guard } from "@/backend/marketing/api-guard";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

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
 * Scheduled workers authenticate with their own secret. Manual runs require
 * a Studio session. Both process only approved jobs that are already due.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.MARKETING_WORKER_SECRET;
  const cronKey = process.env.CRON_SECRET;
  const trusted = (secret && req.headers.get("x-worker-secret") === secret) ||
    (cronKey && req.headers.get("authorization") === `Bearer ${cronKey}`);
  if (!trusted) {
    const denied = await guard();
    if (denied) return denied;
  }
  const result = await runDueJobs(store);
  return NextResponse.json({ ok: true, ...result });
}
