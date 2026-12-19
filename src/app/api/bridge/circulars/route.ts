import { bridgeApi, bridgeLang } from "@/lib/bridge/server";
import { changeCircular, circularHistory, listCirculars, listPublished } from "@/lib/bridge/circulars";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return bridgeApi(req, ["student", "staff", "hod", "admin"], async (actor) => {
    const params = new URL(req.url).searchParams;
    const id = params.get("id");
    if (id) return { history: circularHistory(actor, id) };
    return { circulars: params.get("view") === "history" ? listCirculars(actor) : listPublished(actor) };
  });
}

export async function POST(req: Request) {
  return bridgeApi(req, ["staff", "hod", "admin"], async (actor, body) => {
    const { id, version, stage } = await changeCircular(actor, body, await bridgeLang());
    return { id, version, stage };
  });
}
