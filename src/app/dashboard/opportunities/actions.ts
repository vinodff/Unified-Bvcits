"use server";

import { revalidatePath } from "next/cache";
import { createClient, getSessionUser } from "@/backend/auth/server";
import { can } from "@/shared/auth/roles";
import { isTrackerStatus } from "@/shared/opportunities/tracker";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Save an opportunity, or move it along the application tracker.
 *
 * `can()` checks the role. The `opportunity_saves_insert_own` RLS policy
 * pins user_id to auth.uid() even when a request bypasses this action.
 *
 * The upsert is what makes this idempotent: clicking "Save" on something
 * already saved updates the status rather than raising a duplicate-key error.
 */
export async function setSavedStatus(formData: FormData): Promise<boolean> {
  const user = await getSessionUser();
  if (!user || !can(user.role, "opportunities.read")) return false;

  const opportunityId = String(formData.get("opportunityId") ?? "");
  if (!UUID.test(opportunityId)) return false;

  const status = formData.get("status");
  if (!isTrackerStatus(status)) return false;

  const supabase = await createClient();
  const { error } = await supabase.from("opportunity_saves").upsert(
    { user_id: user.id, opportunity_id: opportunityId, status },
    { onConflict: "user_id,opportunity_id" }
  );

  if (error) {
    console.error("[opportunities] save failed:", error.message);
    return false;
  }

  revalidatePath("/dashboard/opportunities");
  return true;
}

/** Remove a saved opportunity entirely. */
export async function removeSaved(formData: FormData): Promise<boolean> {
  const user = await getSessionUser();
  if (!user) return false;

  const opportunityId = String(formData.get("opportunityId") ?? "");
  if (!UUID.test(opportunityId)) return false;

  const supabase = await createClient();
  // RLS restricts the delete to this user's own row; the eq() on user_id is
  // belt-and-braces so a policy regression cannot turn this into a wider delete.
  const { error } = await supabase
    .from("opportunity_saves")
    .delete()
    .eq("opportunity_id", opportunityId)
    .eq("user_id", user.id);

  if (error) {
    console.error("[opportunities] unsave failed:", error.message);
    return false;
  }

  revalidatePath("/dashboard/opportunities");
  return true;
}
