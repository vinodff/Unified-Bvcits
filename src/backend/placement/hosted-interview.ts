import "server-only";
import { createHash } from "node:crypto";
import type { SessionUser } from "@/backend/auth/server";

const origin = "https://rehearse-student-interviews.vercel.app";
const invitePattern = /^[a-z]{3}-[a-z]{4}-[a-z]{3}\/[A-Za-z0-9_-]{32}$/;
const mediaPattern = /^(?:interviewer(?:-1080|-720)?\.(?:jpg|mp4)|(?:track|mouth|conversation|listening)\.json|mouth\.webp|listening\/[a-z]+-\d{1,2}\.mp4)$/;

export function hostedInterviewInvite() {
  const value = process.env.REHEARSE_INVITE?.trim();
  return value && invitePattern.test(value) ? value : null;
}

export function canUseHostedInterview(user: Pick<SessionUser, "email" | "isActive" | "role">) {
  if (!user.isActive) return false;
  if (user.role === "admin") return true;
  if (user.role !== "student") return false;
  const approved = process.env.REHEARSE_STUDENT_EMAILS?.split(",").map((email) => email.trim().toLowerCase()) ?? [];
  return approved.includes(user.email.trim().toLowerCase());
}

export function interviewServiceTarget(path: string[], method: string, search: URLSearchParams, invite: string) {
  const [area, ...segments] = path;
  const resource = segments.join("/");
  if (area === "media" && method === "GET" && mediaPattern.test(resource)) {
    // This is the asset path for the same authorized invitation used by the original player.
    const footage = createHash("sha256").update(`footage-${invite}`).digest("hex");
    return { url: new URL(`/m/${footage}/${resource}?v=2`, origin), maxBytes: 0, media: true };
  }
  if (area !== "service" || segments.length !== 1) return null;
  const read = method === "GET" && (resource === "options" || resource === "cartesia");
  const write = method === "POST" && ["document", "speech", "transcribe", "evaluate"].includes(resource);
  if (!read && !write) return null;
  const url = new URL(`/api/${resource}`, origin);
  let maxBytes = 4 * 1024 * 1024;
  if (resource === "speech") maxBytes = 16_384;
  if (resource === "evaluate") maxBytes = 128 * 1024;
  if (resource === "document") {
    const type = search.get("type");
    if (!type || !["pdf", "docx", "txt"].includes(type)) return null;
    url.searchParams.set("type", type);
  }
  if (resource === "transcribe" && search.get("cartesia") === "1") {
    url.searchParams.set("cartesia", "1");
    if (search.get("partial") === "1") {
      url.searchParams.set("partial", "1");
      maxBytes = 161_024;
    }
  }
  return { url, maxBytes, media: false };
}

export function interviewSessionId(userId: string, clientSession: string) {
  // Preserve per-student upstream rate limits even when a tab starts a new session.
  if (!/^[a-f0-9]{32}$/.test(clientSession)) return null;
  return createHash("sha256").update(`placement-interview:${userId}`).digest("hex").slice(0, 32);
}
