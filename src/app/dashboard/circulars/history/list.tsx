"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, Search } from "lucide-react";
import type { Circular, Delivery } from "@/backend/bridge/circulars";
import { tri, type Lang } from "@/shared/bridge/shared";
import { historyLink, StageLabel, TelegramStatus } from "../labels";

type RecordSummary = Pick<Circular, "id" | "title" | "department" | "stage" | "version" | "actorName"> &
  { date: string; status?: Delivery };

export function HistoryList({ rows, lang }: { rows: RecordSummary[]; lang: Lang }) {
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState("");
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const search = t("Search by subject or department", "విషయం లేదా విభాగం వెతకండి", "विषय या विभाग खोजें");
  const visible = rows.filter(row => (!stage || row.stage === stage) &&
    (row.title + " " + row.department).toLowerCase().includes(query.trim().toLowerCase()));
  const filters = {
    pending: t("Awaiting review","సమీక్ష కోసం","समीक्षा बाकी"),
    rejected: t("Returned","తిరిగి పంపినవి","लौटाए गए"),
    approved: t("Awaiting publication","ప్రచురణ కోసం","प्रकाशन बाकी"),
    scheduled: t("Scheduled","సమయం నిర్ణయించారు","निर्धारित"),
    published: t("Published","ప్రచురించినవి","प्रकाशित"),
  };
  return <section className="rounded-2xl border border-surface-border bg-white shadow-card">
    <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <label className="relative min-w-0 flex-1">
        <Search aria-hidden size={17} className="absolute left-3 top-3.5 text-stone-500" />
        <input type="search" className="min-h-11 w-full rounded-lg border border-stone-300 pl-10 pr-2 text-sm"
          value={query} aria-label={search} placeholder={search} onChange={e => setQuery(e.target.value)} />
      </label>
      <select className="min-h-11 rounded-lg border border-stone-300 bg-white px-3 text-sm font-medium"
        aria-label={t("Filter by status","స్థితి ఫిల్టర్","स्थिति चुनें")} value={stage} onChange={e => setStage(e.target.value)}>
        <option value="">{t("All statuses","అన్ని స్థితులు","सभी स्थितियाँ")}</option>
        {Object.entries(filters).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
      <span className="text-sm text-ink-muted" aria-live="polite">{visible.length} / {rows.length}</span>
    </div>
    {rows.length === 200 && <p className="px-4 pb-3 text-sm">{t("Showing the latest 200 records.","తాజా 200 రికార్డులు.","नवीनतम 200 रिकॉर्ड।")}</p>}
    <ul className="divide-y divide-surface-border border-t border-surface-border">
      {visible.map(row => <li key={row.id}>
        <Link href={historyLink(row.id)} className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-amber-50/50">
          <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-bold text-ink sm:text-base">{row.title}</p>
              <p className="mt-1 text-xs leading-5 text-ink-muted">{row.department} · {row.date} · v{row.version} · {row.actorName}</p>
            </div>
            <div className="flex flex-col items-start gap-1 sm:max-w-[45%] sm:items-end sm:text-right">
              <StageLabel stage={row.stage} lang={lang} />
              <TelegramStatus status={row.status} lang={lang} />
            </div>
          </div>
          <ChevronRight aria-hidden size={18} className="shrink-0 text-stone-500" />
        </Link>
      </li>)}
    </ul>
    {!visible.length && <p className="p-6 text-sm text-ink-muted">
      {t("No matching circulars.", "సరిపోలే సర్క్యులర్లు లేవు.", "कोई मिलान नहीं मिला।")}{" "}
      <button type="button" className="font-semibold underline" onClick={() => {setQuery(""); setStage("");}}>
        {t("Clear filters","ఫిల్టర్లు తొలగించండి","फ़िल्टर हटाएँ")}
      </button>
    </p>}
  </section>;
}
