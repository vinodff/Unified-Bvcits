import { getSessionUser } from "@/backend/auth/server";
import { can } from "@/shared/auth/roles";
import type { Campaign } from "@/shared/marketing/domain";
import { requireAdmin } from "./auth";

export async function getStudioAccess() {
  const user = await getSessionUser();
  if (user?.role === "faculty" && can(user.role, "marketing.compose")) {
    return { actor: user.id, reviewer: false };
  }
  if (!(await requireAdmin()).ok) return null;
  return { actor: user?.id ?? "admin", reviewer: true };
}

export function canReadStudioCampaign(access: NonNullable<Awaited<ReturnType<typeof getStudioAccess>>>, campaign: Campaign) {
  return access.reviewer || (campaign.studioReviewVersion !== undefined && campaign.createdBy === access.actor);
}
