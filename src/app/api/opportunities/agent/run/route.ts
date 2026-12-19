// Vercel cron runs at 03:00 UTC (08:30 IST). Admins may also run it by POST.
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getSessionUser, getServiceClient } from "@/backend/auth/server";
import { can } from "@/shared/auth/roles";
import { runOpportunityAgent } from "@/backend/opportunities/agent";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

interface Caller {
  ok: boolean;
  trigger: "cron" | "manual";
  userId: string | null;
}

/**
 * Two accepted callers: the platform scheduler holding CRON_SECRET, and a
 * signed-in user with `opportunities.moderate`.
 *
 * When CRON_SECRET is unset the secret path is closed rather than open — the
 * blog cron's reasoning applies unchanged: an unauthenticated endpoint that
 * fires off dozens of outbound requests on every call is a denial-of-wallet
 * hole, not a convenience.
 */
async function authorise(req: NextRequest): Promise<Caller> {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") === `Bearer ${secret}`) {
    return { ok: true, trigger: "cron", userId: null };
  }

  if (req.method !== "POST" || (req.headers.has("origin") && req.headers.get("origin") !== req.nextUrl.origin)) {
    return { ok: false, trigger: "manual", userId: null };
  }
  const user = await getSessionUser();
  if (user && can(user.role, "opportunities.moderate")) {
    return { ok: true, trigger: "manual", userId: user.id };
  }

  return { ok: false, trigger: "manual", userId: null };
}

/**
 * Vercel invokes a cron with **GET**, so that verb has to be the one the
 * scheduler can reach — a POST-only route would deploy fine, report no error,
 * and simply never run. POST is kept for the "Run now" button, which is a
 * state-changing user action and should not be a GET.
 */
export async function GET(req: NextRequest) {
  return handleRun(req);
}

export async function POST(req: NextRequest) {
  return handleRun(req);
}

async function handleRun(req: NextRequest) {
  const caller = await authorise(req);
  if (!caller.ok) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await runOpportunityAgent(getServiceClient(), {
      trigger: caller.trigger,
      triggeredBy: caller.userId,
      force: caller.trigger === "manual" && req.nextUrl.searchParams.get("force") === "1",
    });
    if (!result.reused) {
      revalidatePath("/dashboard/opportunities");
      revalidatePath("/dashboard/opportunities/agent");
    }
    return NextResponse.json(result, { status: result.ok ? 200 : 503 });
  } catch (error) {
    console.error("[opportunity-agent] run failed", (error as Error).message);
    return NextResponse.json({ error: "Unable to run the opportunity agent. Check the run history." }, { status: 500 });
  }
}
