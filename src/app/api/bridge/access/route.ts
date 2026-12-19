import { getServiceClient } from "@/backend/auth/server";
import { account, accountId, changeAccount, validDepartment, writeAssignment } from "@/app/dashboard/access/accounts";
import { bridgeApi, BridgeError } from "@/backend/bridge/server";
import { audit } from "@/backend/bridge/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function activeRole(id: string) {
  const { role, active } = await account(id);
  if (!active || (role !== "student" && role !== "faculty")) {
    throw new BridgeError(409, "Choose an active student or faculty account.");
  }
  return role;
}

export async function GET(req: Request) {
  return bridgeApi(req, ["admin"], async () => {
    const id = accountId(new URL(req.url).searchParams.get("id"));
    const role = await activeRole(id);
    const { data, error } = await getServiceClient().auth.admin.getUserById(id);
    if (error || !data.user) throw new BridgeError(502, "Could not read campus access.");
    const metadata = data.user.app_metadata;
    const department = validDepartment(metadata.campus_department) ? metadata.campus_department : null;
    const assignment = role === "faculty" && department ? metadata.campus_role === "hod" ? "hod" : "staff" : null;
    return { role, assignment, department };
  });
}

export async function POST(req: Request) {
  return bridgeApi(req, ["admin"], async (actor, input) => {
    const id = accountId(input.id);
    if (actor.id === id) throw new BridgeError(403, "Cannot modify your own access.");
    return changeAccount(id, async () => {
      const role = await activeRole(id);
      if (role !== input.role) throw new BridgeError(409, "The role changed. Reload the account.");
      const { assignment, department } = input;
      if (department !== null && !validDepartment(department)) throw new BridgeError(400, "Invalid department.");
      if (assignment !== null && assignment !== "staff" && assignment !== "hod") {
        throw new BridgeError(400, "Invalid assignment.");
      }
      if ((role === "student" || !department) && assignment !== null) {
        throw new BridgeError(400, "Only faculty in a department can hold this assignment.");
      }
      if (role === "faculty" && department && assignment === null) {
        throw new BridgeError(400, "Choose staff or head of department.");
      }
      await writeAssignment(id, assignment, department);
      audit(actor, department ? "access.assigned" : "access.revoked", id, [assignment ?? role,department].filter(Boolean).join(" · "));
      return { role, assignment, department };
    });
  });
}
