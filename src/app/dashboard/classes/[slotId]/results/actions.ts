"use server";

import { revalidatePath } from "next/cache";
import { createClient, getSessionUser } from "@/backend/auth/server";
import { resolveClassRoster } from "../roster";
import { pageLanguage } from "@/backend/i18n/page";
import { gradeFromMarks } from "./grading";

export interface ResultsFormState {
  error: string | null;
  message: string | null;
}

/**
 * Save (draft) or save-and-publish a subject's marks for one semester.
 *
 * Grade, grade point and pass/fail are computed from the marks here — see
 * grading.ts — rather than typed in by faculty, so a subject's grade can never
 * disagree with the marks that produced it.
 *
 * Writes go through the caller's own session, same reasoning as
 * markAttendance(): semester_results grants INSERT/UPDATE to `authenticated`
 * gated by teaches_student() in RLS, so Postgres re-verifies the teaching
 * assignment on every row rather than trusting the one-time roster check.
 */
export async function saveResults(
  slotId: string,
  _prev: ResultsFormState,
  formData: FormData
): Promise<ResultsFormState> {
  const user = await getSessionUser();
  const { t } = await pageLanguage();
  if (!user) return { error: t("Your session expired. Sign in again.", "మీ సెషన్ ముగిసింది. మళ్ళీ సైన్ ఇన్ చేయండి.", "आपका सत्र समाप्त हो गया। फिर से साइन इन करें।"), message: null };

  const context = await resolveClassRoster(slotId, user);
  if (!context) return { error: t("You are not assigned to this class.", "ఈ తరగతి మీకు కేటాయించలేదు.", "यह कक्षा आपको नहीं दी गई है।"), message: null };

  const semester = Number(formData.get("semester"));
  const academicYear = String(formData.get("academicYear") ?? "").trim();
  const publish = formData.get("intent") === "publish";

  if (semester !== 1 && semester !== 2) return { error: t("Semester must be 1 or 2.", "సెమిస్టర్ 1 లేదా 2 అయి ఉండాలి.", "सेमेस्टर 1 या 2 होना चाहिए।"), message: null };
  if (!/^\d{4}-\d{2}$/.test(academicYear)) {
    return { error: t("Academic year must look like 2025-26.", "విద్యా సంవత్సరం 2025-26 లాగా ఉండాలి.", "शैक्षणिक वर्ष 2025-26 जैसा होना चाहिए।"), message: null };
  }

  const rows: Record<string, unknown>[] = [];
  for (const student of context.roster) {
    const internalRaw = formData.get(`internal_${student.id}`);
    const externalRaw = formData.get(`external_${student.id}`);
    if (internalRaw === null && externalRaw === null) continue; // left blank — skip, don't zero it out

    const internal = internalRaw === "" || internalRaw === null ? null : Number(internalRaw);
    const external = externalRaw === "" || externalRaw === null ? null : Number(externalRaw);

    if (internal !== null && (Number.isNaN(internal) || internal < 0 || internal > 30)) {
      return { error: t(`Internal marks for ${student.fullName ?? student.id} must be 0–30.`, `${student.fullName ?? student.id} అంతర్గత మార్కులు 0–30 మధ్య ఉండాలి.`, `${student.fullName ?? student.id} के आंतरिक अंक 0–30 होने चाहिए।`), message: null };
    }
    if (external !== null && (Number.isNaN(external) || external < 0 || external > 70)) {
      return { error: t(`External marks for ${student.fullName ?? student.id} must be 0–70.`, `${student.fullName ?? student.id} బాహ్య మార్కులు 0–70 మధ్య ఉండాలి.`, `${student.fullName ?? student.id} के बाह्य अंक 0–70 होने चाहिए।`), message: null };
    }

    const total = (internal ?? 0) + (external ?? 0);
    const bothPresent = internal !== null && external !== null;
    const graded = bothPresent ? gradeFromMarks(total, 100) : null;

    rows.push({
      student_id: student.id,
      subject_id: context.subject.id,
      semester,
      academic_year: academicYear,
      internal_marks: internal,
      external_marks: external,
      grade: graded?.grade ?? null,
      grade_point: graded?.gradePoint ?? null,
      result_status: graded?.status ?? "pending",
      published: publish && bothPresent,
      published_at: publish && bothPresent ? new Date().toISOString() : null,
      entered_by: user.id,
    });
  }

  if (rows.length === 0) {
    return { error: t("Enter at least one student's marks before saving.", "సేవ్ చేసే ముందు కనీసం ఒక విద్యార్థి మార్కులు నమోదు చేయండి.", "सहेजने से पहले कम से कम एक विद्यार्थी के अंक दर्ज करें।"), message: null };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("semester_results")
    .upsert(rows, { onConflict: "student_id,subject_id,semester,academic_year" });

  if (error) {
    console.error("[results] bulk upsert failed:", error.message);
    return { error: t("Could not save results. Please try again.", "ఫలితాలు సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి.", "परिणाम सहेजे नहीं जा सके। फिर प्रयास करें।"), message: null };
  }

  revalidatePath(`/dashboard/classes/${slotId}/results`);
  return {
    error: null,
    message: publish
      ? t(`Published results for ${rows.filter((r) => r.published).length} student(s).`, `${rows.filter((r) => r.published).length} మంది విద్యార్థుల ఫలితాలు ప్రచురించబడ్డాయి.`, `${rows.filter((r) => r.published).length} विद्यार्थियों के परिणाम प्रकाशित हुए।`)
      : t(`Saved a draft for ${rows.length} student(s).`, `${rows.length} మంది విద్యార్థుల ముసాయిదా సేవ్ అయింది.`, `${rows.length} विद्यार्थियों का मसौदा सहेजा गया।`),
  };
}
