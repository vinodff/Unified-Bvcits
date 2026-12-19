import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/backend/auth/server";
import { bridgeActor } from "./permissions";
import { audit, withinLimit, bridgeDb } from "./db";
import { BridgeError, type BridgeActor, type BridgeRole, type Lang } from "../../shared/bridge/shared";
import { istDate } from "../opportunities/runs";

export { BridgeError };
export async function bridgeLang(): Promise<Lang> {
  // Outside a request (unit tests, scripts) there is no cookie store: default to English.
  let lang: string | undefined;
  try {
    lang = (await cookies()).get("campus_lang")?.value;
  } catch {
    lang = undefined;
  }
  return lang === "te" || lang === "hi" ? lang : "en";
}

export async function requireBridgePage(roles?: readonly BridgeRole[]): Promise<BridgeActor> {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/dashboard");
  const actor = bridgeActor(user);
  if (!actor || (roles && !roles.includes(actor.role))) redirect("/dashboard?denied=1");
  return actor;
}

function json(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function readJson(req: Request, limit = 32_768): Promise<Record<string, unknown>> {
  if (req.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    throw new BridgeError(400, "Expected JSON.");
  }
  if (Number(req.headers.get("content-length")) > limit) throw new BridgeError(413, "Request too large.");
  const reader = req.body?.getReader();
  if (!reader) throw new BridgeError(400, "Missing request.");
  const decoder = new TextDecoder();
  let raw = "", bytes = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > limit) {
      await reader.cancel();
      throw new BridgeError(413, "Request too large.");
    }
    raw += decoder.decode(value, { stream: true });
  }
  try {
    const value: unknown = JSON.parse(raw + decoder.decode());
    if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  } catch { /* Invalid JSON is a client error. */ }
  throw new BridgeError(400, "Invalid JSON.");
}

export async function bridgeApi(req: Request, roles: readonly BridgeRole[] | null,
  handler: (actor: BridgeActor, body: Record<string, unknown>) => Promise<unknown> | unknown) {
  try {
    const origin = req.headers.get("origin");
    if (origin && (!URL.canParse(origin) || new URL(origin).host !== req.headers.get("host"))) return json({ error: "Forbidden" }, 403);
    const user = await getSessionUser();
    if (!user) return json({ error: "Sign in required" }, 401);
    const actor = bridgeActor(user);
    if (!actor) return json({ error: "Forbidden" }, 403);
    const path = new URL(req.url).pathname;
    if (!withinLimit(actor.id + "/" + req.method + path, req.method === "GET" ? 60 : 20)) {
      return json({ error: "Too many requests. Try again in one minute." }, 429);
    }
    if (roles && !roles.includes(actor.role)) {
      audit(actor, "access.denied", path);
      return json({ error: "Forbidden" }, 403);
    }
    try {
      const result = await handler(actor, req.method === "GET" ? {} : await readJson(req));
      return result instanceof Response ? result : json(result);
    } catch (error) {
      // The handler's transaction has rolled back by the time we record its denial.
      if (error instanceof BridgeError && error.status === 403) {
        audit(actor, "access.denied", path, error.auditDetail ?? req.method);
      }
      throw error;
    }
  } catch (error) {
    if (error instanceof BridgeError) return json({ error: error.message }, error.status);
    return json({ error: "The request could not be completed." }, 500);
  }
}

export async function getBridgeAlerts() {
  await requireBridgePage(["student"]);
  const now = new Date();
  return bridgeDb().prepare(`SELECT id,title,organization,deadline,apply_url AS applyUrl
    FROM bridge_alerts WHERE deadline >= ? AND (cutoff IS NULL OR cutoff > ?) ORDER BY deadline,title`)
    .all(istDate(now), now.toISOString()) as {id:string;title:string;organization:string;deadline:string;applyUrl:string}[];
}
