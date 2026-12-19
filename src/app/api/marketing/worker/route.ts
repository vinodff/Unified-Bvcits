// Audit log (spec Section 24) + worker tick (spec Section 29).

import { NextRequest, NextResponse } from "next/server";
import { store } from "@/lib/marketing/storage";
import { runDueJobs } from "@/lib/marketing/queue";
import { guard } from "@/lib/marketing/api-guard";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const denied = await guard();
  if (denied) return denied;
  const { searchParams } = new URL(req.url);
  const limit = Math.min(500, Number(searchParams.get("limit") ?? 200));
  return NextResponse.json({ audit: await store.listAudit(limit) });
}

/**
 * Scheduled workers authenticate with their own secret. Manual runs require
 * a Studio session. Both process only approved jobs that are already due.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.MARKETING_WORKER_SECRET;
  if (!secret || req.headers.get("x-worker-secret") !== secret) {
    const denied = await guard();
    if (denied) return denied;
  }
  const result = await runDueJobs(store);
  return NextResponse.json({ ok: true, ...result });
}
