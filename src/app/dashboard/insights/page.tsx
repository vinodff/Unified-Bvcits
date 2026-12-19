import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSessionUser, getServiceClient } from "@/backend/auth/server";
import { can } from "@/shared/auth/roles";
import { pageLanguage } from "@/backend/i18n/page";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Assistant Insights | BVCITS",
  robots: { index: false, follow: false },
};

interface GapRow {
  question: string;
  times_asked: number;
  times_answered: number;
  miss_rate_pct: number;
  last_asked_at: string;
  sample_phrasings: string[];
}

export default async function InsightsPage() {
  const user = await getSessionUser();
  if (!user) return null;
  if (!can(user.role, "assistant.insights")) notFound();
  const { lang, t, loc } = await pageLanguage();

  const { data, error } = await getServiceClient()
    .from("assistant_gap_report")
    .select("*")
    .limit(50);

  const rows = (data ?? []) as GapRow[];

  return (
    <div lang={lang} className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy">{t("Assistant insights", "సహాయకుడి విశ్లేషణ", "सहायक विश्लेषण")}</h1>
        <p className="mt-1 text-sm text-ink-muted">
          {t("Questions visitors asked the campus assistant that it could not answer, ranked by how often they were missed. This is the content backlog.",
            "క్యాంపస్ సహాయకుడు సమాధానం ఇవ్వలేని ప్రశ్నలు, ఎన్నిసార్లు తప్పిపోయాయో దాని ప్రకారం. ఇవి చేర్చవలసిన సమాచారం.",
            "वे प्रश्न जिनका कैंपस सहायक जवाब नहीं दे सका, कितनी बार छूटे उसके क्रम में। यही जोड़ने लायक सामग्री है।")}
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-md border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">
          {t("Could not load insights. Try again shortly.", "విశ్లేషణ లోడ్ కాలేదు. కాసేపటి తర్వాత ప్రయత్నించండి.", "विश्लेषण लोड नहीं हुआ। थोड़ी देर बाद प्रयास करें।")}
        </p>
      )}

      {rows.length === 0 && !error ? (
        <p className="rounded-xl border border-dashed border-surface-border bg-white p-8 text-center text-sm text-ink-muted">
          {t("No gaps recorded in the last 90 days.", "గత 90 రోజుల్లో లోపాలు నమోదు కాలేదు.", "पिछले 90 दिनों में कोई कमी दर्ज नहीं हुई।")}
        </p>
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => (
            <li key={row.question} className="rounded-xl border border-surface-border bg-white p-5 shadow-card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h2 className="font-semibold text-navy">{row.question}</h2>
                <span className="shrink-0 rounded-full bg-crimson-100 px-2.5 py-0.5 text-xs font-semibold text-crimson">
                  {t(`${row.miss_rate_pct}% missed`, `${row.miss_rate_pct}% తప్పిపోయాయి`, `${row.miss_rate_pct}% छूटे`)}
                </span>
              </div>
              <p className="mt-1 text-sm text-ink-muted">
                {t(`Asked ${row.times_asked}×, answered ${row.times_answered}×. Last asked`, `${row.times_asked} సార్లు అడిగారు, ${row.times_answered} సార్లు సమాధానం. చివరిసారి`, `${row.times_asked} बार पूछा, ${row.times_answered} बार जवाब। पिछली बार`)}{" "}
                {new Date(row.last_asked_at).toLocaleDateString(loc, {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
                .
              </p>
              {row.sample_phrasings?.length > 0 && (
                <p className="mt-2 text-xs italic text-ink-muted">
                  &ldquo;{row.sample_phrasings.join("”  “")}&rdquo;
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
