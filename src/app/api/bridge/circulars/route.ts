import { bridgeApi, BridgeError, bridgeLang } from "@/backend/bridge/server";
import type { BridgeRole } from "@/shared/bridge/shared";
import { changeCircular, circularHistory, circularRevision, listCirculars, listPublished } from "@/backend/bridge/circulars";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const id = params.get("id");
  const view = params.get("view") ?? (id ? "history" : "published");
  const roles: BridgeRole[] = view === "review" ? ["hod"]
    : view === "schedule" ? ["admin"]
    : view === "history" ? ["staff", "hod", "admin"]
    : ["student", "staff", "hod", "admin"];

  return bridgeApi(req, roles, (actor) => {
    if (id && view === "history") return { history: circularHistory(actor, id) };
    if (view === "changes") return { revision: circularRevision(actor) };
    if (view === "published") return { circulars: listPublished(actor) };
    if (view === "review" || view === "schedule" || view === "history") {
      return { circulars: listCirculars(actor, view) };
    }
    throw new BridgeError(400, "Unknown circular view.");
  });
}

export async function POST(req: Request) {
  return bridgeApi(req, ["staff", "hod", "admin"], async (actor, body) => {
    const { id, version, stage } = await changeCircular(actor, body, await bridgeLang());
    return { id, version, stage };
  });
}
