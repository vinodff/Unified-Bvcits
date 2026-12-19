import type { SessionUser } from "../auth/server";
import type { BridgeActor, BridgeRole } from "../../shared/bridge/shared";

export function bridgeActor(user: SessionUser | null): BridgeActor | null {
  if (!user?.isActive) return null;
  let role: BridgeRole;
  if (user.role === "faculty") {
    role = user.campusAssignment === "hod" && user.campusDepartment ? "hod" : "staff";
  } else if (user.role === "student" || user.role === "admin") {
    role = user.role;
  } else return null;

  return {
    id: user.id,
    name: user.fullName?.trim() || role,
    role,
    department: user.role === "admin" ? null : user.campusDepartment ?? null,
  };
}
