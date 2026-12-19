"use server";

import { revalidatePath } from "next/cache";
import { createClient, getSessionUser } from "@/backend/auth/server";
import { can, isUserRole, type UserRole } from "@/shared/auth/roles";
import { pageLanguage } from "@/backend/i18n/page";
import { requestMail } from "@/backend/bridge/email";

export interface AnnouncementFormState {
  error: string | null;
  ok: boolean;
}

/**
 * Publish an announcement.
 *
 * Authorization is enforced twice on purpose. The `can()` check gives a useful
 * message and avoids a pointless round trip; the RLS policy
 * `announcements_insert_staff` is the actual boundary — it re-checks the role
 * server-side and pins author_id to auth.uid(), so a crafted request that skips
 * this action cannot forge authorship or post as a student.
 */
export async function createAnnouncement(
  _prev: AnnouncementFormState,
  formData: FormData
): Promise<AnnouncementFormState> {
  const user = await getSessionUser();
  const { t } = await pageLanguage();
  if (!user) return { error: t("Your session expired. Sign in again.", "మీ సెషన్ ముగిసింది. మళ్ళీ సైన్ ఇన్ చేయండి.", "आपका सत्र समाप्त हो गया। फिर से साइन इन करें।"), ok: false };
  if (!can(user.role, "announcements.write")) {
    return { error: t("Your role cannot post announcements.", "మీ పాత్రకు ప్రకటనలు పోస్ట్ చేసే అనుమతి లేదు.", "आपकी भूमिका घोषणाएँ पोस्ट नहीं कर सकती।"), ok: false };
  }

  const title = String(formData.get("title") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();

  if (title.length < 3) return { error: t("Title must be at least 3 characters.", "శీర్షిక కనీసం 3 అక్షరాలు ఉండాలి.", "शीर्षक कम से कम 3 अक्षरों का होना चाहिए।"), ok: false };
  if (!body) return { error: t("Announcement body cannot be empty.", "ప్రకటన సందేశం ఖాళీగా ఉండకూడదు.", "घोषणा का संदेश खाली नहीं हो सकता।"), ok: false };
  if (body.length > 8000) return { error: t("Announcement body is too long (max 8000).", "ప్రకటన చాలా పొడవుగా ఉంది (గరిష్టం 8000).", "घोषणा बहुत लंबी है (अधिकतम 8000)।"), ok: false };

  // An empty audience means "everyone" in the RLS predicate, so unchecking all
  // boxes is a valid choice rather than an error.
  const audience = formData
    .getAll("audience")
    .map(String)
    .filter((r): r is UserRole => isUserRole(r));

  const departmentRaw = String(formData.get("department") ?? "").trim();
  const department = departmentRaw === "" ? null : departmentRaw;

  const expiresRaw = String(formData.get("expiresAt") ?? "").trim();
  let expiresAt: string | null = null;
  if (expiresRaw) {
    const parsed = new Date(expiresRaw);
    if (Number.isNaN(parsed.getTime())) return { error: t("Expiry date is not valid.", "ముగింపు తేదీ సరైనది కాదు.", "समाप्ति तिथि मान्य नहीं है।"), ok: false };
    // The DB check constraint requires expires_at > publish_at; catching it
    // here gives a better message than a raw constraint violation.
    if (parsed.getTime() <= Date.now()) {
      return { error: t("Expiry must be in the future.", "ముగింపు సమయం భవిష్యత్తులో ఉండాలి.", "समाप्ति भविष्य में होनी चाहिए।"), ok: false };
    }
    expiresAt = parsed.toISOString();
  }

  const supabase = await createClient();
  const { data: created, error } = await supabase.from("announcements").insert({
    title,
    body,
    author_id: user.id,
    audience,
    department,
    expires_at: expiresAt,
    pinned: formData.get("pinned") === "on",
    published: formData.get("publish") === "on",
  }).select("id").single();

  if (error) {
    console.error("[announcements] insert failed:", error.message);
    return { error: t("Could not save the announcement. Please try again.", "ప్రకటన సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి.", "घोषणा सहेजी नहीं जा सकी। फिर प्रयास करें।"), ok: false };
  }

  // The worker emails it once it is published (now, or when a draft is published later).
  if (formData.get("email") === "on" && created?.id) requestMail("announcement", String(created.id), user.id);

  revalidatePath("/dashboard/announcements");
  revalidatePath("/dashboard/services");
  return { error: null, ok: true };
}

/** Take a notice down. Unpublishing is the takedown path — expires_at cannot be backdated. */
export async function setAnnouncementPublished(id: string, published: boolean): Promise<void> {
  const user = await getSessionUser();
  if (!user || !can(user.role, "announcements.write")) return;

  const supabase = await createClient();
  // RLS (announcements_update_own) restricts this to the author or an admin.
  await supabase.from("announcements").update({ published }).eq("id", id);

  revalidatePath("/dashboard/announcements");
  revalidatePath("/dashboard/services");
}
