"use server";

import { revalidatePath } from "next/cache";
import { createClient, getSessionUser } from "@/backend/auth/server";
import { resolveClassRoster } from "../roster";
import { pageLanguage } from "@/backend/i18n/page";

export interface MarkAttendanceState {
  error: string | null;
  message: string | null;
}

const VALID_STATUS = new Set(["present", "absent", "late"]);

/**
 * Bulk-save one date's attendance for a class.
 *
 * The actual write goes through the caller's OWN session (createClient()),
 * not the service role — attendance_records already grants INSERT/UPDATE to
 * `authenticated`, gated by the `teaches_student()` RLS check in
 * 0007_student_records.sql. Using the caller's session here means Postgres
 * itself re-verifies the teaching assignment on every row, not just the
 * one-time roster check in resolveClassRoster() — belt and braces on the
 * part that actually mutates data.
 */
export async function markAttendance(
  slotId: string,
  _prev: MarkAttendanceState,
  formData: FormData
): Promise<MarkAttendanceState> {
  const user = await getSessionUser();
  const { t } = await pageLanguage();
  if (!user) return { error: t("Your session expired. Sign in again.", "మీ సెషన్ ముగిసింది. మళ్ళీ సైన్ ఇన్ చేయండి.", "आपका सत्र समाप्त हो गया। फिर से साइन इन करें।"), message: null };

  const context = await resolveClassRoster(slotId, user);
  if (!context) return { error: t("You are not assigned to this class.", "ఈ తరగతి మీకు కేటాయించలేదు.", "यह कक्षा आपको नहीं दी गई है।"), message: null };

  const classDate = String(formData.get("classDate") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(classDate)) {
    return { error: t("Pick a valid date.", "సరైన తేదీ ఎంచుకోండి.", "मान्य तिथि चुनें।"), message: null };
  }
  // A faculty member marking a class that hasn't happened yet is very likely
  // marking the wrong date, not the wrong roster — catch it before it becomes
  // a row a student later disputes.
  if (classDate > new Date().toISOString().slice(0, 10)) {
    return { error: t("Cannot mark attendance for a future date.", "భవిష్యత్ తేదీకి హాజరు నమోదు చేయలేరు.", "भविष्य की तिथि के लिए उपस्थिति दर्ज नहीं हो सकती।"), message: null };
  }

  const rows = context.roster.map((student) => {
    const raw = String(formData.get(`status_${student.id}`) ?? "present");
    const status = VALID_STATUS.has(raw) ? raw : "present";
    return {
      student_id: student.id,
      subject_id: context.subject.id,
      class_date: classDate,
      status,
      marked_by: user.id,
    };
  });

  if (rows.length === 0) {
    return { error: t("This class has no students to mark yet.", "ఈ తరగతిలో ఇంకా విద్యార్థులు లేరు.", "इस कक्षा में अभी कोई विद्यार्थी नहीं है।"), message: null };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("attendance_records")
    .upsert(rows, { onConflict: "student_id,subject_id,class_date" });

  if (error) {
    console.error("[attendance] bulk upsert failed:", error.message);
    return { error: t("Could not save attendance. Please try again.", "హాజరు సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి.", "उपस्थिति सहेजी नहीं जा सकी। फिर प्रयास करें।"), message: null };
  }

  revalidatePath(`/dashboard/classes/${slotId}/attendance`);
  return { error: null, message: t(`Saved attendance for ${rows.length} student${rows.length === 1 ? "" : "s"} on ${classDate}.`, `${classDate} న ${rows.length} మంది విద్యార్థుల హాజరు సేవ్ అయింది.`, `${classDate} को ${rows.length} विद्यार्थियों की उपस्थिति सहेजी गई।`) };
}
