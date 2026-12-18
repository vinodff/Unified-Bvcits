import { apiRoute } from "@/backend/campusbridge/api";
import { resumeFeedback, TARGET_ROLES } from "@/backend/campusbridge/resume-feedback";
import { resumeSchema } from "@/backend/campusbridge/validation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Score out of 100 + exactly three specific improvements. The resume text is not stored. */
export const POST = apiRoute({ access: "resume.score", rateLimit: "resume", body: resumeSchema }, async ({ body }) => ({
  feedback: resumeFeedback(body.text, { role: body.role, jobDescription: body.jobDescription }),
  roles: Object.fromEntries(Object.entries(TARGET_ROLES).map(([k, v]) => [k, v.label])),
}));

export const GET = apiRoute({ access: "resume.score", rateLimit: "read" }, async () => ({
  roles: Object.fromEntries(Object.entries(TARGET_ROLES).map(([k, v]) => [k, v.label])),
}));
