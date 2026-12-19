import { createClient, getSessionUser } from "@/backend/auth/server";
import { withinLimit } from "@/backend/bridge/db";
import { applicationListing } from "@/backend/opportunities/application-server";
import { makeApplicationNote } from "@/shared/opportunities/application-note";
import { extractResumeText } from "@/backend/resume/extract-file";
import { parsePastedResume } from "@/shared/resume/parse-paste";

export const runtime = "nodejs";

function result(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

// Reading a résumé never launches a browser, submits a job or changes the profile.
export async function POST(request: Request) {
  const host = request.headers.get("host");
  if (!host || request.headers.get("origin") !== new URL(request.url).protocol + "//" + host ||
      request.headers.get("sec-fetch-site") !== "same-origin") return result({}, 403);
  const length = Number(request.headers.get("content-length"));
  if (!length || length > 2 * 1024 * 1024 + 32_768 ||
      !request.headers.get("content-type")?.startsWith("multipart/form-data;")) return result({}, 400);

  const user = await getSessionUser();
  if (user?.role !== "student") return result({}, 403);
  if (!withinLimit("autofill/" + user.id, 12)) return result({}, 429);
  const form = await request.formData().catch(() => null);
  const file = form?.get("resume");
  if (!(file instanceof File) || file.type !== "application/pdf" || file.size > 2 * 1024 * 1024 ||
      await file.slice(0, 5).text() !== "%PDF-") return result({}, 400);

  const listing = await applicationListing(await createClient(), String(form?.get("id")), user.id);
  if (!listing || listing.key !== form?.get("reviewKey")) return result({}, 409);
  const extracted = await extractResumeText(file);
  if (!extracted.ok && !extracted.noText) return result({}, 400);
  const sections = parsePastedResume(extracted.ok ? extracted.text : "");
  const contact = sections.contact;
  const { note, method } = await makeApplicationNote({
    opportunity: listing.opportunity, sections, fullName: contact.fullName,
    profile: { department: user.department },
  });
  // A valid scan can still be attached, with the applicant supplying the missing details.
  return result({ contact, note, method }, extracted.ok ? 200 : 422);
}
