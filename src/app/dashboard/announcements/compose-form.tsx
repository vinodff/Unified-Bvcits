"use client";

import { useActionState } from "react";
import { createAnnouncement, type AnnouncementFormState } from "./actions";
import { USER_ROLES, DEPARTMENT_OPTIONS } from "@/shared/auth/roles";
import { tri, type Lang } from "@/shared/bridge/shared";
import { userRoleName } from "@/backend/i18n/roles";

const initialState: AnnouncementFormState = { error: null, ok: false };

const inputCls =
  "w-full rounded-md border border-surface-border bg-white px-3.5 py-2.5 text-sm text-ink outline-none transition focus:border-crimson focus:ring-2 focus:ring-crimson-100";

export function ComposeForm({ lang }: { lang: Lang }) {
  const [state, formAction, pending] = useActionState(createAnnouncement, initialState);
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);

  return (
    <form action={formAction} className="space-y-4 rounded-xl border border-surface-border bg-white p-6 shadow-card">
      <h2 className="text-lg font-bold text-navy">{t("New announcement", "కొత్త ప్రకటన", "नई घोषणा")}</h2>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-ink">{t("Title", "శీర్షిక", "शीर्षक")}</span>
        <input name="title" required minLength={3} maxLength={200} className={inputCls} placeholder={t("e.g. Mid-term timetable published", "ఉదా: మిడ్-టర్మ్ టైమ్‌టేబుల్ ప్రచురించబడింది", "उदा. मिड-टर्म समय सारणी प्रकाशित")} />
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-ink">{t("Message", "సందేశం", "संदेश")}</span>
        <textarea name="body" required rows={5} maxLength={8000} className={inputCls} placeholder={t("What do they need to know?", "వారు ఏమి తెలుసుకోవాలి?", "उन्हें क्या जानना चाहिए?")} />
      </label>

      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-ink">{t("Who should see this?", "ఇది ఎవరు చూడాలి?", "इसे कौन देखे?")}</legend>
        <p className="mb-2 text-xs text-ink-muted">{t("Leave all unchecked to show it to everyone.", "అందరికీ చూపాలంటే ఏదీ ఎంచుకోకండి.", "सभी को दिखाने के लिए कुछ भी न चुनें।")}</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {USER_ROLES.map((role) => (
            <label key={role} className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" name="audience" value={role} className="rounded border-surface-border" />
              {userRoleName(role, lang)}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-ink">{t("Department (optional)", "విభాగం (ఐచ్ఛికం)", "विभाग (वैकल्पिक)")}</span>
          <select name="department" className={inputCls} defaultValue="">
            <option value="">{t("All departments", "అన్ని విభాగాలు", "सभी विभाग")}</option>
            {DEPARTMENT_OPTIONS.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-sm font-medium text-ink">{t("Expires (optional)", "ముగింపు (ఐచ్ఛికం)", "समाप्ति (वैकल्पिक)")}</span>
          <input type="datetime-local" name="expiresAt" className={inputCls} />
        </label>
      </div>

      <div className="flex flex-wrap gap-5">
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" name="publish" defaultChecked className="rounded border-surface-border" />
          {t("Publish immediately", "వెంటనే ప్రచురించండి", "तुरंत प्रकाशित करें")}
        </label>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" name="pinned" className="rounded border-surface-border" />
          {t("Pin to top", "పైన పిన్ చేయండి", "ऊपर पिन करें")}
        </label>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" name="email" className="rounded border-surface-border" />
          {t("Also email it to the audience", "ప్రేక్షకులకు ఈమెయిల్ కూడా పంపండి", "दर्शकों को ईमेल भी करें")}
        </label>
      </div>

      {state.error && (
        <p role="alert" className="rounded-md border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}
      {state.ok && (
        <p role="status" className="rounded-md border border-green-100 bg-green-50 px-3 py-2 text-sm text-green-700">
          {t("Announcement saved.", "ప్రకటన సేవ్ అయింది.", "घोषणा सहेजी गई।")}
        </p>
      )}

      <button type="submit" disabled={pending} className="btn-primary disabled:opacity-60">
        {pending ? t("Saving…", "సేవ్ అవుతోంది…", "सहेजा जा रहा है…") : t("Save announcement", "ప్రకటన సేవ్ చేయండి", "घोषणा सहेजें")}
      </button>
    </form>
  );
}
