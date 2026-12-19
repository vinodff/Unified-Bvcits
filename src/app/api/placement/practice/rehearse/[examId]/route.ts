import { getServiceClient, getSessionUser } from "@/backend/auth/server";
import { practiceIdPattern } from "@/backend/placement/practice";
import { rehearseMeeting } from "@/backend/placement/rehearse";

const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };

export async function POST(request: Request, { params }: { params: Promise<{ examId: string }> }) {
  const origin = request.headers.get("origin");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== request.headers.get("host")) {
    return Response.json({ error: "Forbidden" }, { headers, status: 403 });
  }

  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in to open the interview." }, { headers, status: 401 });
  const meeting = rehearseMeeting(user);
  if (!meeting) return Response.json({ error: "This account does not have a Rehearse invitation." }, { headers, status: 403 });

  const { examId } = await params;
  if (!practiceIdPattern.test(examId)) return Response.json({ error: "Invalid interview." }, { headers, status: 404 });
  const { data: pack, error } = await getServiceClient().from("exam_definitions").select("id")
    .eq("id", examId).eq("status", "published").not("practice_paper_id", "is", null).maybeSingle();
  if (error) return Response.json({ error: "The interview could not be loaded." }, { headers, status: 500 });
  if (!pack) return Response.json({ error: "Interview not found." }, { headers, status: 404 });

  return new Response(null, { status: 303, headers: { ...headers, Location: meeting } });
}
