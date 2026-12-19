import { after } from "next/server";
import { getServiceClient } from "@/backend/auth/server";
import { audit } from "@/backend/bridge/db";
import { bridgeApi, BridgeError } from "@/backend/bridge/server";
import { practiceDestination, practiceIdPattern, processPracticePack } from "@/backend/placement/practice";
import { DEPARTMENT_OPTIONS } from "@/shared/auth/roles";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function GET(request: Request) {
  return bridgeApi(request, ["admin"], () => ({ mode: practiceDestination().mode }));
}

export async function POST(request: Request) {
  return bridgeApi(request, ["admin"], async (actor, body) => {
    const id = body.id;
    if (typeof id !== "string" || !practiceIdPattern.test(id)) throw new BridgeError(400, "Invalid request ID.");

    const client = getServiceClient();
    if (body.action === "retry") {
      const { data, error } = await client.from("exam_definitions").update({ status: "draft", error_message: null })
        .eq("id", id).eq("status", "failed").not("practice_mail_mode", "is", null).select("id").maybeSingle();
      if (error) throw new BridgeError(500, "Could not retry practice preparation.");
      if (!data) throw new BridgeError(409, "This practice request is no longer waiting for a retry.");
      audit(actor, "placement.practice.retry", id);
    } else {
      const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ") : "";
      const description = typeof body.description === "string" ? body.description.trim() : "";
      const department = body.department ?? null;
      if (name.length < 2 || name.length > 120 || description.length > 500 ||
          (department !== null && !DEPARTMENT_OPTIONS.some((option) => option === department))) {
        throw new BridgeError(400, "Enter a company or exam name and select a valid student audience.");
      }
      const destination = practiceDestination();
      const { error: insertError } = await client.from("exam_definitions").insert({
        id, name, description: description || null, created_by: actor.id, practice_department: department,
        practice_origin: destination.origin, practice_mail_mode: destination.mode,
      });
      if (insertError?.code === "23505") {
        const { data, error } = await client.from("exam_definitions")
          .select("created_by,name,description,practice_department,practice_mail_mode").eq("id", id).maybeSingle();
        if (error) throw new BridgeError(500, "Could not read the existing practice request.");
        if (!data?.practice_mail_mode || data.created_by !== actor.id || data.name !== name ||
            data.description !== (description || null) || data.practice_department !== department) {
          throw new BridgeError(409, "This request ID is already in use.");
        }
      } else if (insertError) {
        throw new BridgeError(500, "Could not save the practice request.");
      } else {
        audit(actor, "placement.practice.request", id, destination.mode);
      }
    }

    after(async () => {
      try { await processPracticePack(client, id); }
      catch (error) { console.error("[placement] Practice pack will retry", id, error); }
    });
    return Response.json({ id, accepted: true }, { status: 202, headers: { "Cache-Control": "private, no-store" } });
  });
}
