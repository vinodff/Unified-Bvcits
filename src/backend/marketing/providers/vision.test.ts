import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { analyzeCampaignAssets } from "../agents/image-analysis";
import type { CampaignAsset, CampaignFact } from "../../../shared/marketing/domain";
import type { StorageProvider } from "../storage";

const observation = {
  people: "group", stage: true, banner: true, branding: false, certificates: false,
  trophy: false, audience: false, speaker: false, groupPhoto: true, activity: false,
  campus: false, textVisible: ["Event"], summary: "A group poses on stage.",
};

const request = vi.fn<typeof fetch>();
const campaignId = "camp_test";
let root: string;
let upload: string;
let photo: string;

beforeEach(async () => {
  vi.stubGlobal("fetch", request.mockReset());
  vi.stubEnv("OPENAI_API_KEY", "test-key");
  vi.stubEnv("MARKETING_VISION", "openai");
  vi.stubEnv("MARKETING_VISION_MODEL", "test-model");
  vi.stubEnv("OPENAI_BASE_URL", "https://api.openai.com/v1/");
  root = await fs.mkdtemp(path.join(os.tmpdir(), "bvcits-vision-"));
  vi.spyOn(process, "cwd").mockReturnValue(root);
  upload = path.join(root, ".data", "marketing", "uploads", campaignId);
  await fs.mkdir(upload, { recursive: true });
  photo = path.join(upload, "img_test.png");
  await sharp({ create: { width: 2048, height: 512, channels: 3, background: "red" } })
    .withMetadata().png().toFile(photo);
});

afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await fs.rm(root, { recursive: true, force: true });
});

async function runAnalysis(files = [photo], initialFacts: CampaignFact[] = []) {
  const assets: CampaignAsset[] = files.map((originalFile, i) => ({
    id: `as_${i}`, campaignId, originalFile, type: "image", aiGenerated: false,
    mimeType: "image/png", sizeBytes: 123, createdAt: "2026-01-01",
    metadata: { adminTags: ["private-tag", 123] },
  }));
  const saveAsset = vi.fn<StorageProvider["saveAsset"]>();
  const replaceFacts = vi.fn<StorageProvider["replaceFacts"]>();
  const run = vi.fn();
  const store = {
    listAssets: async () => assets.length ? [...assets, { ...assets[0], aiGenerated: true }] : [],
    saveAsset, listFacts: async () => initialFacts, replaceFacts,
  };
  await analyzeCampaignAssets(campaignId, store, run);
  return {
    saved: saveAsset.mock.calls.map(([asset]) => asset),
    facts: replaceFacts.mock.calls[0]?.[1] ?? initialFacts,
    summary: run.mock.calls[0][1],
  };
}

describe("marketing photo analysis", () => {
  it("posts only the resized, metadata-free image and keeps observations on the asset", async () => {
    const content = JSON.stringify({ ...observation, winners: true });
    request.mockResolvedValue(Response.json({ choices: [{ message: { content } }] }));
    const { saved, facts, summary } = await runAnalysis();
    expect(request).toHaveBeenCalledOnce();
    const [endpoint, init] = request.mock.calls[0];
    expect(endpoint).toBe("https://api.openai.com/v1/chat/completions");
    expect(init).toMatchObject({
      method: "POST", redirect: "error", signal: expect.any(AbortSignal),
      headers: { Authorization: "Bearer test-key" },
    });
    const body = JSON.parse(String(init?.body));
    expect(body.model).toBe("test-model");
    expect(body.response_format.json_schema.strict).toBe(true);
    expect(body.messages[1].content[1].type).toBe("image_url");
    const url = body.messages[1].content[1].image_url.url;
    expect(url).toMatch(/^data:image\/jpeg;base64,/);
    const meta = await sharp(Buffer.from(url.split(",")[1], "base64")).metadata();
    expect(meta).toMatchObject({ width: 1536, height: 384, format: "jpeg" });
    expect(meta.exif).toBeUndefined();
    expect(init?.body).not.toContain("img_test");
    expect(init?.body).not.toContain("private-tag");
    expect(saved[0].dimensions).toEqual({ width: 2048, height: 512 });
    expect(saved[0].observations).toContain(observation.summary);
    expect(saved[0].observations?.join(" ")).not.toMatch(/winners/i);
    expect(facts).toEqual([]);
    expect(summary).toContain("1 of 1");
  });

  it("rejects unrelated paths, disguised files, oversized uploads and remote URLs before calling OpenAI", async () => {
    const other = path.join(root, "img_other.png");
    const fake = path.join(upload, "img_fake.png");
    const large = path.join(upload, "img_large.png");
    await fs.copyFile(photo, other);
    await fs.writeFile(fake, '<svg width="20" height="20" xmlns="http://www.w3.org/2000/svg"></svg>');
    await fs.copyFile(photo, large);
    await fs.truncate(large, 16 * 1024 * 1024);
    const { saved, summary } = await runAnalysis([other, fake, large, "https://example.org/img_test.png"]);
    expect(request).not.toHaveBeenCalled();
    expect(saved).toEqual([]);
    expect(summary).toContain("Skipped 4");
  });

  it("rejects directories linked outside the campaign", async () => {
    const outside = path.join(root, "external");
    await fs.rename(upload, outside);
    await fs.symlink(outside, upload, "junction");
    const { saved } = await runAnalysis();
    expect(request).not.toHaveBeenCalled();
    expect(saved).toEqual([]);
  });

  it.each([
    ["API error", new Response("private response", { status: 429 })],
    ["invalid fields", Response.json({ choices: [{ message: { content: JSON.stringify({ ...observation, stage: "false" }) } }] })],
    ["refusal", Response.json({ choices: [{ message: { refusal: "private response" } }] })],
  ])("distinguishes %s from invalid uploads and retains only local context", async (_, response) => {
    request.mockResolvedValue(response);
    const { saved, facts, summary } = await runAnalysis();
    expect(summary).toContain("Vision failed for 1");
    expect(summary).not.toContain("private response");
    expect(saved[0].observations).toEqual(["Administrator tags only: private-tag.", "2048×512px, PNG image."]);
    expect(facts).toEqual([]);
  });

  it("stays offline without a key and makes no visual claims", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    const { saved, summary } = await runAnalysis();
    expect(request).not.toHaveBeenCalled();
    expect(summary).toContain("Vision disabled");
    expect(saved[0].observations?.join(" ")).not.toMatch(/faces|people visible/i);
  });

  it("removes stale unverified observations even after photos are archived", async () => {
    const stale: CampaignFact = {
      field: "imageAnalysis", source: "ai_observation", verified: false, confidence: 0.6, value: ["old"],
    };
    const verified = { ...stale, verified: true, value: ["confirmed"] };
    const { facts } = await runAnalysis([], [stale, verified]);
    expect(facts).toEqual([verified]);
    expect(request).not.toHaveBeenCalled();
  });
});
