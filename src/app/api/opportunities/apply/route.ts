import { revalidatePath } from "next/cache";
import { createClient, getSessionUser } from "@/backend/auth/server";
import { withinLimit } from "@/backend/bridge/db";
import { applicationInput, employerTarget } from "@/shared/opportunities/application";
import {
  applicationListing, applicationStatus, beginApplication, confirmApplication,
  finishApplication, localDesktop, resetApplication, trackApplication,
} from "@/backend/opportunities/application-server";

export const runtime = "nodejs";

function response(status: string, http = 200, tracked?: boolean) {
  return Response.json({ status, tracked }, { status: http, headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const host = request.headers.get("host");
  if (!host || request.headers.get("origin") !== new URL(request.url).protocol + "//" + host ||
      request.headers.get("sec-fetch-site") !== "same-origin") return response("invalid", 403);
  const size = Number(request.headers.get("content-length"));
  if (!size || size > 2 * 1024 * 1024 + 32_768 ||
      !request.headers.get("content-type")?.startsWith("multipart/form-data;")) return response("invalid", 400);

  const user = await getSessionUser();
  if (user?.role !== "student") return response("invalid", 403);
  const studentId = user.id;
  if (!withinLimit("applications/" + studentId, 8)) return response("busy", 429);
  const form = await request.formData().catch(() => null);
  if (!form) return response("invalid", 400);
  const action = form.get("action");
  const client = await createClient();
  const listing = await applicationListing(client, String(form.get("id")), studentId);
  if (!listing) return response("stale", 409);
  const { opportunity, key, tracked } = listing;
  const { applyUrl, id, title, organization } = opportunity;
  if (form.get("reviewKey") !== key || form.get("url") !== applyUrl ||
      form.get("title") !== title || form.get("organization") !== organization) {
    return response("stale", 409);
  }
  if (tracked) return response("submitted", 200, true);

  async function complete() {
    const saved = await trackApplication(client, studentId, id).catch(() => false);
    if (saved) revalidatePath("/dashboard/opportunities");
    return response("submitted", 200, saved);
  }
  if (action === "confirm") {
    return confirmApplication(key) === "submitted" ? complete() : response("busy", 409);
  }
  if (action === "reset") return response(resetApplication(key));
  if (action !== "apply") return response("invalid", 400);

  const target = employerTarget(opportunity);
  if (!localDesktop(host) || !target) return response("unavailable", 403);
  const data = await applicationInput(form);
  if (!data) return response("invalid", 400);
  if (!beginApplication(key)) {
    const status = applicationStatus(key);
    return status === "submitted" ? complete() : response(status, 409);
  }
  try {
    const { runApplication } = await import("@/backend/opportunities/apply-browser");
    const result = await runApplication(target, data);
    finishApplication(key, result);
    return result === "submitted" ? complete() : response(result);
  } catch {
    finishApplication(key, "unknown");
    return response("unknown", 502);
  }
}
