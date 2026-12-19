import Link from "next/link";
import {
  circularInbox, circularRevision, listPublished,
} from "@/backend/bridge/circulars";
import { tri, type BridgeActor, type Lang } from "@/shared/bridge/shared";
import { CircularRefresh } from "./refresh";

import { historyLink, root, StageLabel } from "./labels";
export { historyLink, root, StageLabel, TelegramStatus } from "./labels";

export function formatDate(value: string, lang: Lang) {
  return new Intl.DateTimeFormat(lang + "-IN", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata",
  }).format(new Date(value)) + " IST";
}

type Props = { actor: BridgeActor; lang: Lang };
const section = "rounded-xl border border-surface-border bg-white p-4 shadow-card [overflow-wrap:anywhere]";
const line = "flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 text-sm last:pb-0";

export function CircularInbox({ actor, lang }: Props) {
  const rows = circularInbox(actor);
  if (!rows.length) return null;
  return (
    <section className={section}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold text-navy">{tri(lang, "Circulars in progress", "సర్క్యులర్ అభ్యర్థనలు", "परिपत्र अनुरोध")}</h2>
        <Link href={root + "/history"} className="text-sm font-semibold text-crimson hover:underline">
          {tri(lang, "Full history", "అన్ని అభ్యర్థనలు", "सभी अनुरोध")} →
        </Link>
      </div>
      <ul className="divide-y divide-surface-border">
        {rows.map(row => <li key={row.id}>
          <Link href={actor.role === "hod" && row.stage === "pending" ? root + "/review#" + row.id
            : actor.role === "admin" && (row.stage === "approved" || row.stage === "scheduled") ? root + "/schedule#" + row.id
            : historyLink(row.id)} className={line + " group"}>
            <span className="font-semibold group-hover:underline">{row.department} · {row.title}</span>
            <StageLabel lang={lang} stage={row.stage} />
          </Link>
        </li>)}
      </ul>
    </section>
  );
}

/** Keep department notices separate from college announcements and their audiences. */
export function CircularSummary({ actor, lang, publishedOnly = false }: Props & { publishedOnly?: boolean }) {
  const revision = circularRevision(actor);
  const rows = listPublished(actor, 3);
  return (
    <>
      <CircularRefresh revision={revision} />
      {!publishedOnly && <CircularInbox actor={actor} lang={lang} />}
      {rows.length > 0 && <section className={section}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-navy">{tri(lang, "Latest circulars", "తాజా సర్క్యులర్లు", "नए परिपत्र")}</h2>
          <Link href={root} className="text-sm font-semibold text-crimson hover:underline">
            {tri(lang, "All circulars", "అన్ని సర్క్యులర్లు", "सभी परिपत्र")} →
          </Link>
        </div>
        <ul className="divide-y divide-surface-border">
          {rows.map(row => <li key={row.id}>
            <Link href={root + "#" + row.id} className={line + " group"}>
              <span className="font-semibold group-hover:underline">{row.title}</span>
              <span className="text-xs text-ink-soft">{row.department} · {formatDate(row.updatedAt, lang)}</span>
            </Link>
          </li>)}
        </ul>
      </section>}
    </>
  );
}
