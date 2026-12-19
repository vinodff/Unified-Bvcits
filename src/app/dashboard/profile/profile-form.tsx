"use client";

import { useActionState } from "react";
import { updateProfile, type ProfileFormState } from "./actions";
import { DEPARTMENT_OPTIONS, type UserRole } from "@/shared/auth/roles";
import { type Lang, tri } from "@/shared/bridge/shared";

const initialState: ProfileFormState = { error: null, ok: false };

const inputCls =
  "w-full rounded-md border border-surface-border bg-white px-3.5 py-2.5 text-sm text-ink outline-none transition focus:border-crimson focus:ring-2 focus:ring-crimson-100";

export interface ProfileInitial {
  fullName: string;
  phone: string;
  department: string;
  rollNumber: string;
  employeeId: string;
  studyYear: number | null;
  section: string;
  organization: string;
}

/** Only ask for fields that make sense for the role — a recruiter has no roll number. */
const SHOWS_ACADEMIC: readonly UserRole[] = ["student"];
const SHOWS_EMPLOYMENT: readonly UserRole[] = ["faculty", "management"];
const SHOWS_ORGANIZATION: readonly UserRole[] = ["recruiter", "trainer", "regulatory"];
const SHOWS_DEPARTMENT: readonly UserRole[] = ["student", "faculty", "management"];

export function ProfileForm({ role, initial, lang }: { role: UserRole; initial: ProfileInitial; lang: Lang }) {
  const [state, formAction, pending] = useActionState(updateProfile, initialState);
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const departments: Record<string, string> = {
    Mechanical: t("Mechanical", "మెకానికల్", "मैकेनिकल"),
    Civil: t("Civil", "సివిల్", "सिविल"),
    "Basic Sciences & Humanities": t("Basic Sciences & Humanities", "ప్రాథమిక శాస్త్రాలు మరియు మానవీయ శాస్త్రాలు", "मूल विज्ञान और मानविकी"),
  };

  return (
    <form action={formAction} className="space-y-4 rounded-xl border border-surface-border bg-white p-6 shadow-card">
      {role === "student" && <h2 className="text-lg font-bold text-navy">{t("Personal and academic details", "వ్యక్తిగత మరియు విద్యా వివరాలు", "व्यक्तिगत और शैक्षणिक विवरण")}</h2>}
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-ink">{t("Full name", "పూర్తి పేరు", "पूरा नाम")}</span>
        <input name="fullName" required minLength={2} maxLength={120} defaultValue={initial.fullName} className={inputCls} />
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-ink">{t("Mobile", "మొబైల్ నంబర్", "मोबाइल नंबर")}</span>
        <input name="phone" type="tel" inputMode="tel" defaultValue={initial.phone} className={inputCls}
          placeholder={t("10-digit number", "10 అంకెల నంబర్", "10 अंकों का नंबर")} />
      </label>

      {SHOWS_DEPARTMENT.includes(role) && (
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-ink">{t("Department", "విభాగం", "विभाग")}</span>
          <select name="department" defaultValue={initial.department} className={inputCls}>
            <option value="">{t("Not set", "ఎంచుకోలేదు", "चयन नहीं हुआ")}</option>
            {DEPARTMENT_OPTIONS.map((d) => (
              <option key={d} value={d}>{departments[d] ?? d}</option>
            ))}
          </select>
        </label>
      )}

      {SHOWS_ACADEMIC.includes(role) && (
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-ink">{t("Roll number", "రోల్ నంబర్", "रोल नंबर")}</span>
            <input name="rollNumber" maxLength={40} defaultValue={initial.rollNumber} className={inputCls} />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-ink">{t("Year", "సంవత్సరం", "वर्ष")}</span>
            <select name="studyYear" defaultValue={initial.studyYear ?? ""} className={inputCls}>
              <option value="">—</option>
              {[1, 2, 3, 4].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-ink">{t("Section", "సెక్షన్", "सेक्शन")}</span>
            <input name="section" maxLength={10} defaultValue={initial.section} className={inputCls} />
          </label>
        </div>
      )}

      {SHOWS_EMPLOYMENT.includes(role) && (
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-ink">{t("Employee ID", "ఉద్యోగి ఐడీ", "कर्मचारी आईडी")}</span>
          <input name="employeeId" maxLength={40} defaultValue={initial.employeeId} className={inputCls} />
        </label>
      )}

      {SHOWS_ORGANIZATION.includes(role) && (
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-ink">{t("Organization", "సంస్థ", "संस्था")}</span>
          <input name="organization" maxLength={160} defaultValue={initial.organization} className={inputCls} />
        </label>
      )}

      {state.error && (
        <p role="alert" className="rounded-md border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}
      {state.ok && (
        <p role="status" className="rounded-md border border-green-100 bg-green-50 px-3 py-2 text-sm text-green-700">
          {t("Profile saved.", "ప్రొఫైల్ సేవ్ అయింది.", "प्रोफ़ाइल सहेजी गई।")}
        </p>
      )}

      <button type="submit" disabled={pending} className="btn-primary disabled:opacity-60">
        {pending ? t("Saving…", "సేవ్ అవుతోంది…", "सहेज रहे हैं…") : role === "student"
          ? t("Save personal details", "వ్యక్తిగత వివరాలు సేవ్ చేయండి", "व्यक्तिगत विवरण सहेजें")
          : t("Save profile", "ప్రొఫైల్ సేవ్ చేయండి", "प्रोफ़ाइल सहेजें")}
      </button>
    </form>
  );
}
