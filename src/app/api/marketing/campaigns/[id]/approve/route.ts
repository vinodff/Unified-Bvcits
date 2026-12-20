// Approval gate (spec Sections 22, 29): the ONLY road from READY_FOR_REVIEW
// to publishing. Server-side re-verification: content exists for every chosen
// platform, quality gate passed, asset hashes captured at approval time.

import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { guard } from "@/backend/marketing/api-guard";
import { store } from "@/backend/marketing/storage";
import { newId, nowIso } from "@/backend/marketing/storage";
import { runDueJobs, schedulePublishing } from "@/backend/marketing/queue";
import { getStudioAccess } from "@/backend/marketing/studio-access";
import { readStudioMedia } from "@/backend/marketing/studio-media";
import { StudioConflict, updateStudioCampaign } from "@/backend/marketing/studio";
import { setCampaignStatus } from "@/backend/marketing/agents/supervisor";
import type { Approval, Platform } from "@/shared/marketing/domain";

export const dynamic = "force-dynamic";

const VALID_PLATFORMS: Platform[] = ["website", "instagram", "facebook", "linkedin", "whatsapp"];

async function sha256File(p: string): Promise<string> {
  const buf = await readStudioMedia(p);
  return createHash("sha256").update(buf).digest("hex");
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
  const denied = await guard();
  if (denied) return denied;
  const { id } = await params;
  let campaign = await store.getCampaign(id);
  if (!campaign) return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  const guided = campaign.studioReviewVersion !== undefined;
  const actor = (await getStudioAccess())?.actor ?? "admin";
  if (campaign.status !== "READY_FOR_REVIEW" && campaign.status !== "APPROVED") {
    return NextResponse.json({ error: `Approval requires READY_FOR_REVIEW (current: ${campaign.status})` }, { status: 409 });
  }

  const body = (await req.json().catch(() => ({}))) as { platforms?: Platform[]; scheduledAt?: string; tz?: string; version?: number; publishNow?: boolean; resume?: boolean };
  if (guided && campaign.status === "APPROVED" && body?.resume === true) {
    const existing = await store.getLatestApproval(campaign.id);
    if (!existing || existing.status !== "approved" || existing.contentVersion !== campaign.studioReviewVersion ||
        body.version !== existing.contentVersion || campaign.approvedVersion !== existing.contentVersion) {
      return NextResponse.json({ error: "The saved approval does not match this preview." }, { status: 409 });
    }
    const jobs = await schedulePublishing(store, campaign, existing.contentVersion, actor);
    return NextResponse.json({ approval: existing, jobs, campaign });
  }
  const platforms = [...new Set(Array.isArray(body?.platforms) ? body.platforms.filter((p) => VALID_PLATFORMS.includes(p)) : [])];
  if (!platforms.length) return NextResponse.json({ error: "platforms required" }, { status: 400 });
  const now = guided && body.publishNow === true;
  const scheduledAt = now ? nowIso() : body.scheduledAt ?? new Date(Date.now() + 15 * 60 * 1000).toISOString();
  if (Number.isNaN(Date.parse(scheduledAt))) return NextResponse.json({ error: "invalid scheduledAt" }, { status: 400 });
  if (guided && !now && Date.parse(scheduledAt) <= Date.now()) return NextResponse.json({ error: "Choose a future publishing time." }, { status: 400 });

  const content = await store.listContentVersions(id);
  const version = Math.max(0, ...content.map(c => c.version));
  if (guided && (!campaign.studioReviewVersion || body.version !== version || campaign.studioReviewVersion !== version)) {
    return NextResponse.json({ error: "Only the currently submitted preview can be approved." }, { status: 409 });
  }
  for (const p of platforms) {
    if (!content.some(c => c.platform === p && c.version === version)) return NextResponse.json({ error: `No current preview for ${p}.` }, { status: 409 });
  }

  // Every chosen platform must have a connected account BEFORE approval is
  // recorded — otherwise we'd leave a half-approved campaign behind.
  const accounts = await store.listSocialAccounts();
  for (const p of platforms) {
    if (!accounts.some((a) => a.platform === p && (a.status === "connected" || a.status === "mock"))) {
      return NextResponse.json({ error: `No connected ${p} account — connect one in Social Accounts first.` }, { status: 409 });
    }
  }

  // Quality gate must have passed for this version.
  const quality = await store.getQuality(id, version);
  if (!quality || quality.verdict !== "pass") {
    return NextResponse.json({ error: `Quality gate not passed for v${version} (${quality?.verdict ?? "no check"})` }, { status: 409 });
  }

  // Capture hashes of the media that will be published (hash match is
  // re-verified at publish time by the worker).
  const assets = await store.listAssets(id);
  const assetHashes: Record<string, string> = {};
  const images = assets.filter(x => x.aiGenerated && !x.archived && (!guided ||
    (x.metadata?.contentVersion === version && platforms.some(platform => platform === x.metadata?.platform))));
  if (guided && platforms.some(platform => !images.some(asset => asset.metadata?.platform === platform))) {
    return NextResponse.json({ error: "A branded image is required for every selected channel." }, { status: 409 });
  }
  for (const a of images) {
    try {
      assetHashes[a.id] = await sha256File(a.originalFile);
    } catch {
      if (guided) return NextResponse.json({ error: "The approved image must be available before scheduling." }, { status: 409 });
    }
  }

  const approval: Approval = {
    id: newId("appr"),
    campaignId: id,
    contentVersion: version,
    approvedBy: actor,
    approvedAt: nowIso(),
    platforms,
    scheduledAt,
    assetHashes,
    status: "approved",
  };
  const schedule = {
    platforms,
    times: Object.fromEntries(platforms.map((p) => [p, scheduledAt])) as Record<Platform, string>,
    tz: body.tz ?? "Asia/Kolkata",
  };
  if (guided) {
    if (campaign.status !== "READY_FOR_REVIEW") return NextResponse.json({ error: "This post is already being approved." }, { status: 409 });
    campaign = await updateStudioCampaign(store, campaign, { status: "APPROVED", approvedVersion: version, approvalInvalidated: false, schedule });
    try {
      await store.saveApproval(approval);
    } catch (error) {
      await updateStudioCampaign(store, campaign, { status: "READY_FOR_REVIEW", approvedVersion: undefined });
      throw error;
    }
  } else {
    await store.saveApproval(approval);
    campaign.approvedVersion = version;
    campaign.approvalInvalidated = false;
    campaign.schedule = schedule;
    await store.saveCampaign(campaign);
    await setCampaignStatus(store, campaign, "APPROVED", actor, { note: `approved v${version} for ${platforms.join(", ")}` });
  }

  const jobs = await schedulePublishing(store, campaign, version, actor);
  if (now) await runDueJobs(store, campaign.id);
  return NextResponse.json({ approval, jobs: now ? await store.listPublishJobs(id) : jobs, campaign: now ? await store.getCampaign(id) : campaign });
  } catch (e) {
    if (e instanceof StudioConflict) return NextResponse.json({ error: e.message }, { status: 409 });
    console.error("Marketing Studio approval failed", e);
    return NextResponse.json({ error: "Approval or publishing could not be completed. Check the post status before retrying." }, { status: 500 });
  }
}
