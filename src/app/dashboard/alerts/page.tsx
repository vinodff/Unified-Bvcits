import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { Listen } from "@/frontend/components/bridge/Listen";
import { bridgeLang, getBridgeAlerts } from "@/backend/bridge/server";
import { tri } from "@/shared/bridge/shared";
import { dueLabel, safeListing } from "@/backend/bridge/matches";
import { daysUntil } from "@/backend/opportunities/score";

export default async function DeadlineAlerts() {
  // getBridgeAlerts authenticates the student before reading any reminders.
  const [lang, reminders] = await Promise.all([bridgeLang(), getBridgeAlerts()]);
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const now = new Date();
  const alerts = reminders.filter(item => {
    const days = daysUntil(item.deadline, now);
    return days !== null && days >= 0 && days <= 3 && safeListing(item.applyUrl);
  });
  const intro = t("Reminders appear three days before applications close. Dates follow Indian Standard Time.",
    "దరఖాస్తు గడువుకు మూడు రోజుల ముందు ఇక్కడ గుర్తు చేస్తాము. తేదీలు భారత కాలమానం ప్రకారం ఉంటాయి.",
    "आवेदन की अंतिम तिथि से तीन दिन पहले यहाँ सूचना दिखती है। सभी तिथियाँ भारतीय समय के अनुसार हैं।");
  const empty = t("No upcoming deadlines in the next three days.", "రాబోయే మూడు రోజుల్లో గడువులు లేవు.", "अगले तीन दिनों में कोई समय सीमा नहीं है।");
  return (
    <div lang={lang} className="max-w-4xl space-y-5 [overflow-wrap:anywhere]">
      <header>
        <h1 className="text-2xl font-bold">{t("Deadline alerts", "గడువు హెచ్చరికలు", "अंतिम तिथि अलर्ट")}</h1>
        <p className="mt-1 text-ink-soft">{intro}</p>
      </header>
      {!alerts.length ? (
        <section className="space-y-3 rounded-xl border border-surface-border bg-white p-5">
          <p>{empty}</p>
          <Listen lang={lang} text={intro + " " + empty} hosted />
        </section>
      ) : (
        <ul className="divide-y divide-surface-border rounded-xl border border-surface-border bg-white shadow-card">
          {alerts.map(({ id, title, organization, deadline, applyUrl }) => {
            const days = daysUntil(deadline, now);
            const when = days === 0 ? t("Today", "ఈరోజు", "आज") : days === 1 ? t("Tomorrow", "రేపు", "कल")
              : t(`${days} days left`, `ఇంకా ${days} రోజులు`, `${days} दिन शेष`);
            const date = dueLabel(deadline, lang);
            return (
              <li key={id} className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <p className="text-sm font-semibold text-maroon">{when} · {date}</p>
                  <h2 className="mt-1 text-lg font-semibold">{title}</h2>
                  <p className="text-sm text-ink-soft">{organization}</p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Listen lang={lang} text={[title, organization, when, date].join(". ")} hosted />
                  <a href={applyUrl} target="_blank" rel="noopener noreferrer" className="btn-primary">
                    <ExternalLink size={16} aria-hidden />{t("Open listing", "వివరాలు చూడండి", "विवरण खोलें")}
                    <span className="sr-only">{title}</span>
                  </a>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Link href="/dashboard/matches" className="inline-block font-semibold underline">{t("View my matches", "నా అవకాశాలు చూడండి", "मेरे अवसर देखें")}</Link>
    </div>
  );
}
