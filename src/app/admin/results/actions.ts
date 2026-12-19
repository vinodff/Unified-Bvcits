"use server";

import { revalidatePath } from "next/cache";

import { can } from "@/shared/auth/roles";
import { getServiceClient, getSessionUser } from "@/backend/auth/server";
import { pageLanguage } from "@/backend/i18n/page";

/**
 * Batch lifecycle actions for the results portal.
 *
 * Every one of these runs on the SERVICE-ROLE client, which bypasses RLS
 * completely — `0010_results_portal.sql` grants `authenticated` select only, so
 * there is no user-session path to these writes at all. That makes the
 * `can(...)` check at the top of each action the actual authorization boundary
 * rather than a convenience, which is why it is repeated in full every time
 * instead of being assumed from the page that rendered the button.
 */

export interface BatchActionState {
  error: string | null;
  message: string | null;
}

export const IDLE_STATE: BatchActionState = { error: null, message: null };

async function authorize(): Promise<{ userId: string } | { error: string }> {
  const user = await getSessionUser();
  const { t } = await pageLanguage();
  if (!user) return { error: t("Your session has expired. Sign in again.", "మీ సెషన్ ముగిసింది. మళ్ళీ సైన్ ఇన్ చేయండి.", "आपका सत्र समाप्त हो गया। फिर से साइन इन करें।") };
  if (!can(user.role, "results.publish")) return { error: t("Your role cannot publish results.", "మీ పాత్రకు ఫలితాలు ప్రచురించే అనుమతి లేదు.", "आपकी भूमिका परिणाम प्रकाशित नहीं कर सकती।") };
  return { userId: user.id };
}

function batchIdFrom(formData: FormData): string | null {
  const id = String(formData.get("batchId") ?? "").trim();
  return /^[0-9a-f-]{36}$/i.test(id) ? id : null;
}

/** Make a draft batch visible to students. */
export async function publishBatch(_prev: BatchActionState, formData: FormData): Promise<BatchActionState> {
  const auth = await authorize();
  if ("error" in auth) return { error: auth.error, message: null };
  const { t } = await pageLanguage();

  const batchId = batchIdFrom(formData);
  if (!batchId) return { error: t("That batch could not be identified.", "ఆ బ్యాచ్‌ను గుర్తించలేకపోయాం.", "वह बैच पहचाना नहीं जा सका।"), message: null };

  const supabase = getServiceClient();

  // Read first so the confirmation can name the batch, and so publishing an
  // empty batch — which would tell students "no results found" — is caught.
  const { data: batch } = await supabase
    .from("result_batches")
    .select("title, row_count, status")
    .eq("id", batchId)
    .maybeSingle();

  if (!batch) return { error: t("That batch no longer exists.", "ఆ బ్యాచ్ ఇప్పుడు లేదు.", "वह बैच अब मौजूद नहीं है।"), message: null };
  if (batch.row_count === 0) {
    return { error: t("That batch has no result rows, so publishing it would show students nothing.", "ఆ బ్యాచ్‌లో ఫలిత వరుసలు లేవు, ప్రచురిస్తే విద్యార్థులకు ఏమీ కనిపించదు.", "उस बैच में कोई परिणाम पंक्ति नहीं है, प्रकाशित करने पर विद्यार्थियों को कुछ नहीं दिखेगा।"), message: null };
  }

  const { error } = await supabase
    .from("result_batches")
    .update({ status: "published", published_at: new Date().toISOString() })
    .eq("id", batchId);

  if (error) return { error: (console.error("results publish failed:", error.message), t("Could not publish. Try again shortly.", "ప్రచురించలేకపోయాం. కాసేపటి తర్వాత ప్రయత్నించండి.", "प्रकाशित नहीं हो सका। थोड़ी देर बाद प्रयास करें।")), message: null };

  revalidatePath("/admin/results");
  return { error: null, message: t(`"${batch.title}" is now live. Students can look it up.`, `"${batch.title}" ఇప్పుడు ప్రచురించబడింది. విద్యార్థులు చూడవచ్చు.`, `"${batch.title}" अब प्रकाशित है। विद्यार्थी इसे देख सकते हैं।`) };
}

/**
 * Pull a batch back to draft.
 *
 * `published_at` is deliberately NOT cleared — it records when the results were
 * first released, which stays true even while the batch is temporarily hidden,
 * and clearing it would lose that fact on every correction cycle.
 */
export async function unpublishBatch(_prev: BatchActionState, formData: FormData): Promise<BatchActionState> {
  const auth = await authorize();
  if ("error" in auth) return { error: auth.error, message: null };
  const { t } = await pageLanguage();

  const batchId = batchIdFrom(formData);
  if (!batchId) return { error: t("That batch could not be identified.", "ఆ బ్యాచ్‌ను గుర్తించలేకపోయాం.", "वह बैच पहचाना नहीं जा सका।"), message: null };

  const { error } = await getServiceClient()
    .from("result_batches")
    .update({ status: "draft" })
    .eq("id", batchId);

  if (error) return { error: (console.error("results unpublish failed:", error.message), t("Could not unpublish. Try again shortly.", "ప్రచురణ ఆపలేకపోయాం. కాసేపటి తర్వాత ప్రయత్నించండి.", "प्रकाशन नहीं हटा सके। थोड़ी देर बाद प्रयास करें।")), message: null };

  revalidatePath("/admin/results");
  return { error: null, message: t("Batch hidden from students and returned to draft.", "బ్యాచ్ విద్యార్థుల నుండి దాచబడి ముసాయిదాగా మారింది.", "बैच विद्यार्थियों से छिपाकर मसौदे में लौटाया गया।") };
}

/**
 * Archive a superseded batch.
 *
 * The preferred alternative to deleting: a revaluation sheet replaces an
 * earlier notification, but the earlier one is still the record of what
 * students were told, so it comes out of the lookup without being destroyed.
 */
export async function archiveBatch(_prev: BatchActionState, formData: FormData): Promise<BatchActionState> {
  const auth = await authorize();
  if ("error" in auth) return { error: auth.error, message: null };
  const { t } = await pageLanguage();

  const batchId = batchIdFrom(formData);
  if (!batchId) return { error: t("That batch could not be identified.", "ఆ బ్యాచ్‌ను గుర్తించలేకపోయాం.", "वह बैच पहचाना नहीं जा सका।"), message: null };

  const { error } = await getServiceClient()
    .from("result_batches")
    .update({ status: "archived" })
    .eq("id", batchId);

  if (error) return { error: (console.error("results archive failed:", error.message), t("Could not archive. Try again shortly.", "ఆర్కైవ్ చేయలేకపోయాం. కాసేపటి తర్వాత ప్రయత్నించండి.", "संग्रहित नहीं हो सका। थोड़ी देर बाद प्रयास करें।")), message: null };

  revalidatePath("/admin/results");
  return { error: null, message: t("Batch archived. It is kept on record but no longer appears in lookups.", "బ్యాచ్ ఆర్కైవ్ అయింది. రికార్డులో ఉంటుంది కానీ శోధనలో కనిపించదు.", "बैच संग्रहित हुआ। रिकॉर्ड में रहेगा पर खोज में नहीं दिखेगा।") };
}

/**
 * Delete a batch and its marks.
 *
 * Guarded by typing the batch title back, because this cascades to every result
 * row in the batch and there is no undo. A published batch cannot be deleted at
 * all — students have already seen it, so the correct move is unpublish or
 * archive, and forcing that ordering removes the "wrong row in the list" class
 * of accident entirely.
 *
 * Student identity rows survive: a hall ticket's date of birth belongs to the
 * student, not to this upload, and deleting it would break their access to
 * every OTHER batch they appear in.
 */
export async function deleteBatch(_prev: BatchActionState, formData: FormData): Promise<BatchActionState> {
  const auth = await authorize();
  if ("error" in auth) return { error: auth.error, message: null };
  const { t } = await pageLanguage();

  const batchId = batchIdFrom(formData);
  if (!batchId) return { error: t("That batch could not be identified.", "ఆ బ్యాచ్‌ను గుర్తించలేకపోయాం.", "वह बैच पहचाना नहीं जा सका।"), message: null };

  const supabase = getServiceClient();
  const { data: batch } = await supabase
    .from("result_batches")
    .select("title, status")
    .eq("id", batchId)
    .maybeSingle();

  if (!batch) return { error: t("That batch no longer exists.", "ఆ బ్యాచ్ ఇప్పుడు లేదు.", "वह बैच अब मौजूद नहीं है।"), message: null };
  if (batch.status === "published") {
    return { error: t("Unpublish or archive this batch before deleting it.", "తొలగించే ముందు ఈ బ్యాచ్ ప్రచురణ ఆపండి లేదా ఆర్కైవ్ చేయండి.", "हटाने से पहले इस बैच का प्रकाशन हटाएँ या संग्रहित करें।"), message: null };
  }

  const confirmation = String(formData.get("confirmTitle") ?? "").trim();
  if (confirmation !== batch.title) {
    return { error: t("Type the batch title exactly to confirm deletion.", "తొలగింపును నిర్ధారించడానికి బ్యాచ్ శీర్షికను సరిగ్గా టైప్ చేయండి.", "हटाने की पुष्टि के लिए बैच शीर्षक ठीक वैसा ही लिखें।"), message: null };
  }

  const { error } = await supabase.from("result_batches").delete().eq("id", batchId);
  if (error) return { error: (console.error("results delete failed:", error.message), t("Could not delete. Try again shortly.", "తొలగించలేకపోయాం. కాసేపటి తర్వాత ప్రయత్నించండి.", "हटाया नहीं जा सका। थोड़ी देर बाद प्रयास करें।")), message: null };

  revalidatePath("/admin/results");
  return { error: null, message: t(`Deleted "${batch.title}" and all of its result rows.`, `"${batch.title}" మరియు దాని ఫలిత వరుసలన్నీ తొలగించబడ్డాయి.`, `"${batch.title}" और उसकी सभी परिणाम पंक्तियाँ हटाई गईं।`) };
}
