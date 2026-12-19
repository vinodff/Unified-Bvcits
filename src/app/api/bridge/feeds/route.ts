import { revalidatePath } from "next/cache";
import { getServiceClient } from "@/backend/auth/server";
import { audit, withinLimit } from "@/backend/bridge/db";
import { bridgeApi, BridgeError } from "@/backend/bridge/server";
import { runOpportunityAgent } from "@/backend/opportunities/agent";
import { collectDiscovery } from "@/backend/opportunities/discover";

export const maxDuration = 300;

export async function POST(req: Request) {
  return bridgeApi(req, ["admin"], async actor => {
    if (!withinLimit("feeds.refresh", 1)) {
      audit(actor, "feeds.throttled", "opportunities");
      throw new BridgeError(429, "Retry in one minute.");
    }
    audit(actor, "feeds.started", "opportunities");
    try {
      const result = await runOpportunityAgent(getServiceClient(), {
        trigger: "manual", force: true, triggeredBy: actor.id,
        collect: now => collectDiscovery(now, { publicOnly: true }),
      });
      if (result.reused) {
        audit(actor, "feeds.busy", result.run.id);
        return { status: "busy" };
      }
      const status = result.ok && !result.warning ? "success" : "partial";
      audit(actor, "feeds." + status, result.runId, `${result.discovery?.verified ?? 0} verified, ${result.retired} retired`);
      for (const page of ["feeds", "matches", "opportunities", "opportunities/agent"]) revalidatePath("/dashboard/" + page);
      return { status };
    } catch {
      audit(actor, "feeds.failed", "opportunities");
      throw new BridgeError(503, "Could not refresh opportunity feeds.");
    }
  });
}
