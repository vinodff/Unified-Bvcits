"use server";

import { revalidatePath } from "next/cache";
import { createClient, getSessionUser } from "@/backend/auth/server";
import { preferencesFromForm } from "@/backend/opportunities/preferences";
import { bridgeLang } from "@/backend/bridge/server";
import { tri } from "@/shared/bridge/shared";
import { preferenceError } from "./labels";

export interface ProfileFormState {
  error: string | null;
  ok: boolean;
}

/**
 * Update the signed-in user's own profile.
 *
 * Note what is absent: `role` and `is_active`. They are never read from the
 * form, and even if a crafted request added them, the
 * `guard_profile_privilege_change()` trigger rejects the update. Two
 * independent layers, because this is the one write path a normal user has to
 * their own row.
 */
export async function updateProfile(
  _prev: ProfileFormState,
  formData: FormData
): Promise<ProfileFormState> {
  const [user, lang] = await Promise.all([getSessionUser(), bridgeLang()]);
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  if (!user) return { error: t("Your session expired. Sign in again.", "మీ సెషన్ ముగిసింది. మళ్లీ లాగిన్ అవ్వండి.", "आपका सत्र समाप्त हो गया है। फिर से साइन इन करें।"), ok: false };

  const text = (key: string, max: number): string | null => {
    const value = String(formData.get(key) ?? "").trim();
    return value === "" ? null : value.slice(0, max);
  };

  const fullName = text("fullName", 120);
  if (!fullName || fullName.length < 2) {
    return { error: t("Please enter your full name.", "మీ పూర్తి పేరు నమోదు చేయండి.", "अपना पूरा नाम दर्ज करें।"), ok: false };
  }

  const phone = text("phone", 20);
  if (phone && !/^[0-9+][0-9 +()-]{6,19}$/.test(phone)) {
    return { error: t("Please enter a valid mobile number.", "సరైన మొబైల్ నంబర్ నమోదు చేయండి.", "मान्य मोबाइल नंबर दर्ज करें।"), ok: false };
  }

  const yearRaw = String(formData.get("studyYear") ?? "").trim();
  let studyYear: number | null = null;
  if (yearRaw) {
    const parsed = Number(yearRaw);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 4) {
      return { error: t("Year of study must be between 1 and 4.", "చదువుతున్న సంవత్సరం 1 నుంచి 4 మధ్య ఉండాలి.", "अध्ययन वर्ष 1 से 4 के बीच होना चाहिए।"), ok: false };
    }
    studyYear = parsed;
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: fullName,
      phone,
      department: text("department", 100),
      roll_number: text("rollNumber", 40),
      employee_id: text("employeeId", 40),
      study_year: studyYear,
      section: text("section", 10),
      organization: text("organization", 160),
    })
    .eq("id", user.id);

  if (error) {
    // A duplicate roll number or employee ID is a user-fixable mistake, not a
    // server fault, so it gets its own message.
    if (error.code === "23505") {
      return { error: t("That roll number or employee ID is already registered.",
        "ఆ రోల్ నంబర్ లేదా ఉద్యోగి ఐడీ ఇప్పటికే నమోదైంది.", "वह रोल नंबर या कर्मचारी आईडी पहले से पंजीकृत है।"), ok: false };
    }
    console.error("[profile] update failed:", error.message);
    return { error: t("Could not save your profile.", "మీ ప్రొఫైల్ సేవ్ కాలేదు.", "आपकी प्रोफ़ाइल सहेजी नहीं जा सकी।"), ok: false };
  }

  revalidatePath("/dashboard/profile");
  revalidatePath("/dashboard/services");
  revalidatePath("/dashboard/opportunities");
  revalidatePath("/dashboard/matches");
  revalidatePath("/dashboard");
  return { error: null, ok: true };
}

export async function savePreferences(
  _prev: ProfileFormState,
  formData: FormData
): Promise<ProfileFormState> {
  const [user, lang] = await Promise.all([getSessionUser(), bridgeLang()]);
  if (user?.role !== "student") {
    return { error: tri(lang, "Sign in as a student to save preferences.",
      "ప్రాధాన్యతలు సేవ్ చేయడానికి విద్యార్థిగా లాగిన్ అవ్వండి.", "प्राथमिकताएँ सहेजने के लिए विद्यार्थी के रूप में साइन इन करें।"), ok: false };
  }
  let preferences;
  try {
    preferences = preferencesFromForm(formData);
  } catch (error) {
    return { error: preferenceError(error, lang), ok: false };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({
    data: { opportunity_preferences: preferences },
  });
  if (error) return { error: tri(lang, "Could not save your preferences. Please try again.",
    "మీ ప్రాధాన్యతలు సేవ్ కాలేదు. మళ్లీ ప్రయత్నించండి.", "आपकी प्राथमिकताएँ सहेजी नहीं जा सकीं। फिर प्रयास करें।"), ok: false };
  revalidatePath("/dashboard/profile");
  revalidatePath("/dashboard/opportunities");
  revalidatePath("/dashboard/matches");
  return { error: null, ok: true };
}

/** Turn notification emails (announcements, circulars, matches, deadline reminders) on or off. */
export async function saveEmailAlerts(
  _prev: ProfileFormState,
  formData: FormData
): Promise<ProfileFormState> {
  const [user, lang] = await Promise.all([getSessionUser(), bridgeLang()]);
  if (!user) return { error: tri(lang, "Your session expired. Sign in again.",
    "మీ సెషన్ ముగిసింది. మళ్ళీ సైన్ ఇన్ చేయండి.", "आपका सत्र समाप्त हो गया। फिर से साइन इन करें।"), ok: false };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ data: { email_alerts: formData.get("emailAlerts") === "on" } });
  if (error) return { error: tri(lang, "Could not save your email setting. Please try again.",
    "మీ ఈమెయిల్ సెట్టింగ్ సేవ్ కాలేదు. మళ్లీ ప్రయత్నించండి.", "आपकी ईमेल सेटिंग सहेजी नहीं जा सकी। फिर प्रयास करें।"), ok: false };
  revalidatePath("/dashboard/profile");
  return { error: null, ok: true };
}
