import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { getAdminClient } from "@/backend/supabase/client";

const bucket = "marketing-studio";
const prefix = `${bucket}://`;
const root = path.join(process.cwd(), ".data", "marketing");
const validKey = /^studio\/camp_[a-z0-9_]+\/[a-z0-9_-]+\.jpg$/i;

export async function storeStudioMedia(key: string, bytes: Buffer) {
  if (!validKey.test(key)) throw new Error("Invalid studio media key");
  if (process.env.VERCEL === "1") {
    const { error } = await getAdminClient().storage.from(bucket).upload(key, bytes, { contentType: "image/jpeg", upsert: true });
    if (error) throw new Error("Could not store studio media in the private bucket");
    return prefix + key;
  }
  const destination = path.join(root, key);
  await fs.mkdir(path.dirname(destination), { recursive: true });
  await fs.writeFile(destination, bytes);
  return destination;
}

export async function readStudioMedia(reference: string) {
  if (!reference.startsWith(prefix)) return fs.readFile(reference);
  const key = reference.slice(prefix.length);
  if (!validKey.test(key)) throw new Error("Invalid studio media reference");
  const { data, error } = await getAdminClient().storage.from(bucket).download(key);
  if (error) throw new Error("Could not read studio media from the private bucket");
  return Buffer.from(await data.arrayBuffer());
}

export async function studioMediaUrl(reference: string) {
  const key = reference.startsWith(prefix) ? reference.slice(prefix.length) : "";
  if (!validKey.test(key)) throw new Error("Instagram requires a downloadable image. Run on the hosted studio with private media storage.");
  const { data, error } = await getAdminClient().storage.from(bucket).createSignedUrl(key, 900);
  if (error) throw new Error("Could not prepare the image for Instagram");
  return data.signedUrl;
}

export async function normalizeStudioPhoto(file: File) {
  if (!file.size || file.size > 3_500_000) throw new Error("Each photo must be under 3.5 MB.");
  try {
    const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 40_000_000 });
    const { format } = await image.metadata();
    if (!format || !["jpeg", "png", "webp"].includes(format)) throw new Error("Unsupported photo");
    return await image.rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" }).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
  } catch {
    throw new Error("Choose a readable JPG, PNG or WebP photograph.");
  }
}
