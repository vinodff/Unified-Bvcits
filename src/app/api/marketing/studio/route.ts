import { NextRequest, NextResponse } from "next/server";
import type { Campaign } from "@/shared/marketing/domain";
import { buildCampaignDetail } from "@/backend/marketing/api-payload";
import { store, newId, nowIso } from "@/backend/marketing/storage";
import { getStudioAccess, canReadStudioCampaign } from "@/backend/marketing/studio-access";
import { generateStudioPreview, readStudioBrief, StudioConflict, STUDIO_MAX_PHOTOS, studioPhotos, updateStudioCampaign } from "@/backend/marketing/studio";
import { normalizeStudioPhoto, readStudioMedia, storeStudioMedia } from "@/backend/marketing/studio-media";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

const missing = () => NextResponse.json({ error: "Post not found" }, { status: 404 });
const unauthorized = () => NextResponse.json({ error: "Sign in to Marketing Studio" }, { status: 401 });

function failure(error: unknown) {
  if (error instanceof StudioConflict) return NextResponse.json({ error: error.message }, { status: 409 });
  console.error("Marketing Studio request failed", error);
  return NextResponse.json({ error: "The studio could not finish this step. Try again." }, { status: 500 });
}

export async function GET(req: NextRequest) {
  const access = await getStudioAccess();
  if (!access) return unauthorized();
  try {
    const id = req.nextUrl.searchParams.get("id");
    const assetId = req.nextUrl.searchParams.get("asset");
    if (assetId) {
      const asset = await store.getAsset(assetId);
      const campaign = asset && await store.getCampaign(asset.campaignId);
      if (!campaign || campaign.studioReviewVersion === undefined || !asset || asset.archived || !canReadStudioCampaign(access, campaign)) return missing();
      return new NextResponse(new Uint8Array(await readStudioMedia(asset.originalFile)), {
        headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
      });
    }
    if (id) {
      const campaign = await store.getCampaign(id);
      if (!campaign || !canReadStudioCampaign(access, campaign)) return missing();
      const detail = await buildCampaignDetail(id);
      if (!detail) return missing();
      return NextResponse.json({ ...detail, assets: detail.assets.map(asset => ({
        ...asset, originalFile: campaign.studioReviewVersion === undefined ? asset.originalFile : "", processedFile: undefined,
      })) });
    }
    const [campaigns, brand] = await Promise.all([store.listCampaigns(), store.getBrand()]);
    return NextResponse.json({ campaigns: campaigns.filter(campaign => canReadStudioCampaign(access, campaign)), brand: { colors: brand.colors } });
  } catch (error) { return failure(error); }
}

export async function PUT(req: NextRequest) {
  const access = await getStudioAccess();
  if (!access) return unauthorized();
  try {
    const form = await req.formData();
    const id = form.get("id");
    const existing = typeof id === "string" && id ? await store.getCampaign(id) : null;
    if (id && (!existing || existing.studioReviewVersion === undefined || !canReadStudioCampaign(access, existing))) return missing();
    if (existing && (existing.studioReviewVersion !== 0 ||
        !["DRAFT", "READY_FOR_REVIEW", "CHANGES_REQUESTED", "GENERATION_FAILED"].includes(existing.status))) {
      throw new StudioConflict("This post is already in review or being processed.");
    }
    const brief = readStudioBrief(form);
    const files = form.getAll("photos").filter((entry): entry is File => entry instanceof File);
    if (files.length > STUDIO_MAX_PHOTOS || files.reduce((sum, file) => sum + file.size, 0) > 3_500_000) {
      throw new StudioConflict("Upload up to three photographs totaling no more than 3.5 MB.");
    }
    const previous = existing ? studioPhotos(await store.listAssets(existing.id)) : [];
    if (!files.length && !previous.length) throw new StudioConflict("Add at least one event photograph.");
    const photos = await Promise.all(files.map(file => normalizeStudioPhoto(file).catch(error => { throw new StudioConflict(error.message); })));
    const timestamp = nowIso();
    const schedule = { platforms: brief.platforms, times: {}, tz: "Asia/Kolkata" };
    let campaign: Campaign = existing
      ? await updateStudioCampaign(store, existing, { title: brief.title, schedule, status: "GENERATING" })
      : { id: newId("camp"), title: brief.title, type: "event", status: "GENERATING", source: "manual",
          createdBy: access.actor, createdAt: timestamp, updatedAt: timestamp, studioReviewVersion: 0, schedule };
    if (!existing) {
      await store.saveCampaign(campaign);
      campaign = (await store.getCampaign(campaign.id)) ?? campaign;
    }
    try {
      const currentAssets = await Promise.all(photos.map(async (bytes, index) => {
        const assetId = newId("as");
        const originalFile = await storeStudioMedia(`studio/${campaign.id}/${assetId}.jpg`, bytes);
        return { id: assetId, campaignId: campaign.id, originalFile, type: "image" as const,
          mimeType: "image/jpeg", sizeBytes: bytes.length, aiGenerated: false, createdAt: new Date(Date.parse(timestamp) + index).toISOString() };
      }));
      for (const asset of currentAssets) await store.saveAsset(asset);
      if (currentAssets.length) for (const asset of previous) await store.saveAsset({ ...asset, archived: true });
      await store.replaceFacts(campaign.id, brief.facts);
      const draft = await updateStudioCampaign(store, campaign, { status: "DRAFT" });
      return NextResponse.json({ campaign: draft }, { status: existing ? 200 : 201 });
    } catch (error) {
      await updateStudioCampaign(store, campaign, { status: "GENERATION_FAILED" });
      throw error;
    }
  } catch (error) { return failure(error); }
}

export async function POST(req: NextRequest) {
  const access = await getStudioAccess();
  if (!access) return unauthorized();
  try {
    const body = await req.json();
    const campaign = typeof body?.id === "string" ? await store.getCampaign(body.id) : null;
    if (!campaign || campaign.studioReviewVersion === undefined || !canReadStudioCampaign(access, campaign)) return missing();
    if (body.action === "generate") {
      return NextResponse.json({ campaign: await generateStudioPreview(store, campaign) });
    }
    if (body.action === "submit") {
      const versions = await store.listContentVersions(campaign.id);
      const version = versions.reduce((max, content) => Math.max(max, content.version), 0);
      if (campaign.status !== "READY_FOR_REVIEW" || campaign.studioReviewVersion || body.version !== version ||
          !version || (await store.getQuality(campaign.id, version))?.verdict !== "pass") {
        throw new StudioConflict("Generate and preview the current post before submitting it for approval.");
      }
      const updated = await updateStudioCampaign(store, campaign, { studioReviewVersion: version });
      await store.appendAudit({ id: newId("audit"), at: nowIso(), actor: access.actor, action: "studio_submitted", entity: "campaign", entityId: campaign.id, detail: { version } });
      return NextResponse.json({ campaign: updated });
    }
    if (body.action === "return") {
      if (!access.reviewer) return NextResponse.json({ error: "Only administrators can return a post." }, { status: 403 });
      const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";
      if (campaign.status !== "READY_FOR_REVIEW" || !campaign.studioReviewVersion || body.version !== campaign.studioReviewVersion || !note) {
        throw new StudioConflict("Open the submitted preview and enter a reason for the requested changes.");
      }
      const updated = await updateStudioCampaign(store, campaign, { status: "CHANGES_REQUESTED", studioReviewVersion: 0 });
      await store.appendAudit({ id: newId("audit"), at: nowIso(), actor: access.actor, action: "studio_returned", entity: "campaign", entityId: campaign.id, detail: { note } });
      return NextResponse.json({ campaign: updated });
    }
    return NextResponse.json({ error: "Invalid studio action" }, { status: 400 });
  } catch (error) { return failure(error); }
}
