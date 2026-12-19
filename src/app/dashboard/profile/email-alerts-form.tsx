"use client";

import { useActionState } from "react";
import { tri, type Lang } from "@/shared/bridge/shared";
import { saveEmailAlerts, type ProfileFormState } from "./actions";

const IDLE: ProfileFormState = { error: null, ok: false };

/** One switch for every notification email. Each email links back here. */
export function EmailAlertsForm({ lang, initial, email, student }: { lang: Lang; initial: boolean; email: string; student: boolean }) {
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const [state, action, pending] = useActionState(saveEmailAlerts, IDLE);
  return (
    <form id="email-alerts" action={action} className="space-y-3 rounded-2xl border border-surface-border bg-white p-5 shadow-card">
      <h2 className="text-lg font-bold text-navy">{t("Email alerts", "ఈమెయిల్ హెచ్చరికలు", "ईमेल अलर्ट")}</h2>
      <label className="flex items-start gap-3 text-sm text-ink">
        <input type="checkbox" name="emailAlerts" defaultChecked={initial} className="mt-1 rounded border-surface-border" />
        <span>
          {student
            ? t("Email me important announcements, circulars, new opportunities that match my profile, and reminders 3 days and 1 day before their deadlines.",
              "ముఖ్యమైన ప్రకటనలు, సర్క్యులర్లు, నా ప్రొఫైల్‌కు సరిపోయే కొత్త అవకాశాలు, వాటి గడువుకు 3 రోజులు మరియు 1 రోజు ముందు గుర్తులను నాకు ఈమెయిల్ చేయండి.",
              "मुझे महत्वपूर्ण घोषणाएँ, परिपत्र, मेरी प्रोफ़ाइल से मेल खाते नए अवसर और उनकी अंतिम तिथि से 3 दिन व 1 दिन पहले अनुस्मारक ईमेल करें।")
            : t("Email me announcements sent to my role or department.",
              "నా పాత్ర లేదా విభాగానికి పంపిన ప్రకటనలను నాకు ఈమెయిల్ చేయండి.",
              "मेरी भूमिका या विभाग को भेजी गई घोषणाएँ मुझे ईमेल करें।")}
          <span className="mt-1 block text-xs text-ink-muted">{t("Sent to", "పంపే చిరునామా", "इस पते पर")} {email}</span>
        </span>
      </label>
      <button type="submit" disabled={pending} className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
        {pending ? t("Saving…", "సేవ్ అవుతోంది…", "सहेजा जा रहा है…") : t("Save email setting", "ఈమెయిల్ సెట్టింగ్ సేవ్ చేయండి", "ईमेल सेटिंग सहेजें")}
      </button>
      <p role="status" className="text-sm">
        {state.error ? <span className="text-red-700">{state.error}</span>
          : state.ok ? <span className="text-green-700">{t("Saved.", "సేవ్ అయింది.", "सहेजा गया।")}</span> : null}
      </p>
    </form>
  );
}
