// Image Analysis Agent (spec Section 7): runs the vision provider over uploaded
// photographs, records dimensions (sharp), and stores observations as
// AI observations — never as identity claims.

import { constants, promises as fs } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import type { CampaignAsset, CampaignFact } from "@/shared/marketing/domain";
import { getVision, MockVision, type ImageObservation } from "../providers/vision";
import type { StorageProvider } from "../storage";

// Only the originals written by the marketing upload route may leave the server.
// Reject paths outside this campaign and symlinks, including directory junctions.
async function loadPhoto(campaignId: string, imagePath: string) {
  const filename = path.basename(imagePath);
  const invalid = new Error("Invalid campaign photograph");
  if (!/^[a-zA-Z0-9_-]+$/.test(campaignId) || !/^img_[a-z0-9_]+\.(jpe?g|png|webp|gif)$/i.test(filename)) throw invalid;
  const relative = path.join(".data", "marketing", "uploads", campaignId, filename);
  if (imagePath !== path.join(process.cwd(), relative)) throw invalid;
  const expected = path.join(await fs.realpath(process.cwd()), relative);
  if (path.relative(expected, await fs.realpath(imagePath)) !== "") throw invalid;

  const file = await fs.open(expected, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.nlink !== 1 || !stat.size || stat.size > 15 * 1024 * 1024) throw invalid;
    const bytes = Buffer.alloc(stat.size);
    if ((await file.read(bytes, 0, bytes.length, 0)).bytesRead !== stat.size) throw invalid;
    const photo = sharp(bytes, { limitInputPixels: 48_000_000 });
    const meta = await photo.metadata();
    if (!["jpeg", "png", "webp", "gif"].includes(meta.format)) throw invalid;
    return { photo, meta };
  } finally {
    await file.close();
  }
}

function adminTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 20).filter((tag): tag is string => typeof tag === "string")
    .map((tag) => tag.trim().slice(0, 80)).filter(Boolean);
}

export async function analyzeCampaignAssets(
  campaignId: string,
  store: Pick<StorageProvider, "listAssets" | "saveAsset" | "listFacts" | "replaceFacts">,
  run: (agent: string, summary: string) => Promise<void> | void
): Promise<void> {
  // Older runs copied observations into campaign facts. Writing agents flatten
  // those facts and lose provenance, so keep unverified descriptions on assets.
  const facts = await store.listFacts(campaignId);
  const retained = facts.filter((f) => f.field !== "imageAnalysis" || f.verified || f.source === "admin");
  if (retained.length !== facts.length) await store.replaceFacts(campaignId, retained);

  const assets = await store.listAssets(campaignId);
  const images = assets.filter((a) => a.type === "image" && !a.aiGenerated && !a.archived);
  if (!images.length) {
    await run("Image Analysis Agent", "No photographs uploaded — skipped.");
    return;
  }

  const vision = getVision();
  let analyzed = 0;
  let invalidPhotos = 0;
  let visionErrors = 0;

  for (const asset of images) {
    const loaded = await loadPhoto(campaignId, asset.originalFile).catch(() => null);
    if (!loaded) {
      invalidPhotos++;
      continue;
    }
    const { photo, meta } = loaded;
    const tags = adminTags(asset.metadata?.adminTags);
    let visual = !(vision instanceof MockVision);
    let obs: ImageObservation;
    try {
      obs = await vision.analyze(photo, tags);
    } catch {
      visionErrors++;
      visual = false;
      obs = await new MockVision().analyze(photo, tags);
    }
    const details = [obs.summary, `${meta.width}×${meta.height}px, ${meta.format.toUpperCase()} image.`];
    if (visual) {
      details.push(obs.people === "group" ? "Multiple people visible." : obs.people === "single" ? "One person visible." : "No people visible.");
      if (obs.banner) details.push("Event banner/backdrop visible.");
      if (obs.trophy) details.push("Trophy/prize visible.");
      if (obs.stage) details.push("Stage/dais visible.");
      if (obs.audience) details.push("Audience visible.");
      analyzed++;
    }
    await store.saveAsset({ ...asset, dimensions: { width: meta.width, height: meta.height }, observations: details });
  }

  await run(
    "Image Analysis Agent",
    [
      `OpenAI analyzed ${analyzed} of ${images.length} uploaded photos.`,
      ...(vision instanceof MockVision ? ["Vision disabled. Used local metadata and tags only."] : []),
      ...(visionErrors ? [`Vision failed for ${visionErrors}. Used local metadata and tags only.`] : []),
      ...(invalidPhotos ? [`Skipped ${invalidPhotos} invalid or unreadable photos.`] : []),
    ].join(" ")
  );

}
