import { getServiceClient, getSessionUser } from "@/backend/auth/server";
import { canUseHostedInterview, hostedInterviewInvite, interviewServiceTarget, interviewSessionId } from "@/backend/placement/hosted-interview";
import { practiceIdPattern } from "@/backend/placement/practice";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 45;

const privateHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
type Context = { params: Promise<{ examId: string; path: string[] }> };

function error(status: number, message: string) {
  return Response.json({ error: message }, { status, headers: privateHeaders });
}

async function readUpload(request: Request, maxBytes: number) {
  if (Number(request.headers.get("content-length")) > maxBytes) return null;
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array(0);
  const chunks: Uint8Array<ArrayBufferLike>[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

async function forward(request: Request, { params }: Context) {
  const source = new URL(request.url);
  const declaredOrigin = request.headers.get("origin");
  const host = request.headers.get("host") ?? source.host;
  if ((declaredOrigin && (!URL.canParse(declaredOrigin) || new URL(declaredOrigin).host !== host)) ||
      request.headers.get("sec-fetch-site") === "cross-site") return error(403, "Open the interview from the placement portal.");

  const { examId, path } = await params;
  if (!practiceIdPattern.test(examId)) return error(404, "Interview not found.");
  const user = await getSessionUser();
  if (!user) return error(401, "Sign in to open the interview.");
  if (!canUseHostedInterview(user)) return error(403, "This account does not have access to this interview service.");
  const invite = hostedInterviewInvite();
  if (!invite) return error(503, "The interview service is not configured yet.");
  const target = interviewServiceTarget(path, request.method, source.searchParams, invite);
  if (!target) return error(404, "Interview resource not found.");

  const { data, error: lookupError } = await getServiceClient().from("exam_definitions").select("id")
    .eq("id", examId).eq("status", "published").not("practice_paper_id", "is", null).maybeSingle();
  if (lookupError) return error(500, "The interview could not be loaded.");
  if (!data) return error(404, "Interview not found.");

  const headers = new Headers({ "Accept-Encoding": "identity" });
  if (target.media) {
    const range = request.headers.get("range");
    if (range && /^bytes=\d*-\d*$/.test(range)) headers.set("Range", range);
  } else {
    const session = interviewSessionId(user.id, request.headers.get("x-practice-session") ?? "");
    if (!session) return error(403, "Reload the interview to start a new session.");
    headers.set("X-Practice-Invite", invite);
    headers.set("X-Practice-Session", session);
  }

  try {
    let body: Uint8Array<ArrayBuffer> | undefined;
    if (request.method === "POST") {
      const upload = await readUpload(request, target.maxBytes);
      if (!upload) return error(413, "This upload exceeds the interview size limit.");
      if (!upload.byteLength) return error(400, "The interview request is empty.");
      body = upload;
      headers.set("Content-Type", request.headers.get("content-type") ?? "application/octet-stream");
    }
    const upstream = await fetch(target.url, {
      method: request.method, body, headers, redirect: "error", cache: "no-store",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(35_000)]),
    });
    const type = upstream.headers.get("content-type") ?? "";
    if ((!target.media && !/^application\/(?:json|x-ndjson)\b/i.test(type)) ||
        (target.media && upstream.ok && !/^(?:video\/mp4|image\/(?:jpeg|webp)|application\/(?:json|octet-stream))\b/i.test(type))) {
      await upstream.body?.cancel();
      return error(502, "The interview service returned an unexpected response.");
    }
    if (target.media && !upstream.ok && upstream.status !== 416) {
      await upstream.body?.cancel();
      return error(upstream.status === 404 ? 404 : 502, "The interview media is unavailable.");
    }
    const responseHeaders = new Headers({ ...privateHeaders, "Content-Type": type });
    if (target.media) for (const name of ["content-range", "accept-ranges"]) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    const contentLength = upstream.headers.get("content-length");
    if (target.media && contentLength && !upstream.headers.has("content-encoding")) responseHeaders.set("Content-Length", contentLength);
    return new Response(upstream.body, { headers: responseHeaders, status: upstream.status });
  } catch {
    return error(502, "The interview service could not complete this request. Please try again.");
  }
}

export { forward as GET, forward as POST };
