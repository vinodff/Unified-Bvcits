import Link from "next/link";
import { bridgeDb } from "@/backend/bridge/db";
import { bridgeLang, requireBridgePage } from "@/backend/bridge/server";
import { tri, locale } from "@/shared/bridge/shared";

export const dynamic = "force-dynamic";

interface Entry {
  id: number;
  actor_id: string | null;
  actor: string;
  role: string;
  action: string;
  target: string;
  detail: string;
  created: string;
}

export default async function AuditLog({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  await requireBridgePage(["admin"]);
  const lang = await bridgeLang();
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const cursor = Number((await searchParams).before);
  const before = Number.isSafeInteger(cursor) && cursor > 0 ? cursor : null;
  const rows = bridgeDb().prepare(
    "SELECT id,actor_id,actor,role,action,target,detail,created FROM bridge_audit " +
    "WHERE (? IS NULL OR id < ?) ORDER BY id DESC LIMIT 51"
  ).all(before, before) as unknown as Entry[];
  const dates = new Intl.DateTimeFormat(locale(lang), {
    timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "medium",
  });
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-navy">{t("Audit log", "ఆడిట్ చరిత్ర", "ऑडिट लॉग")}</h1>
        <p className="text-sm text-ink-muted">{t("Read-only history of campus actions, newest first.",
          "క్యాంపస్ చర్యల చరిత్ర. తాజా చర్యలు ముందుగా ఉంటాయి.", "कैंपस की गतिविधियाँ। सबसे हाल की पहले दिखाई गई हैं।")}</p>
      </div>
      {!rows.length ? <p>{t("No entries yet.", "ఇంకా నమోదులు లేవు.", "अभी कोई रिकॉर्ड नहीं है।")}</p>
        : <div className="overflow-x-auto rounded-xl border border-surface-border bg-white shadow-card">
          <table className="w-full min-w-[42rem] text-left text-sm">
            <thead className="bg-surface-subtle text-xs uppercase">
              <tr>{[t("Time", "సమయం", "समय") + " (IST)", t("User", "వినియోగదారు", "उपयोगकर्ता"),
                t("Action", "చర్య", "कार्रवाई"), t("Record", "నమోదు", "रिकॉर्ड")].map(field =>
                <th key={field} scope="col" className="p-4">{field}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 50).map(row => (
                <tr key={row.id} className="border-t border-surface-border align-top">
                  <td className="p-4"><time dateTime={row.created}>{dates.format(new Date(row.created))}</time></td>
                  <td className="max-w-52 break-words p-4">{row.actor}<span className="block text-xs text-ink-muted">{row.role}{row.actor_id ? " · " + row.actor_id.slice(0,8) : ""}</span></td>
                  <td className="max-w-72 break-words p-4"><strong>{row.action}</strong>
                    {row.detail && <span className="mt-1 block text-xs text-ink-muted">{row.detail}</span>}
                  </td>
                  <td className="max-w-56 break-all p-4 font-mono text-xs">{row.action.startsWith("circular.")
                    ? <Link className="underline" href={"/dashboard/circulars/history?id=" + encodeURIComponent(row.target)}>{row.target}</Link>
                    : row.target}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>}
      <nav className="flex flex-wrap gap-5 text-sm font-semibold underline underline-offset-4">
        <Link href="/dashboard/audit">{t("Latest entries", "తాజా నమోదులు", "नवीनतम रिकॉर्ड")}</Link>
        {rows.length > 50 && <Link href={"?before=" + rows[49].id}>{t("Older entries", "పాత నమోదులు", "पुराने रिकॉर्ड")}</Link>}
        <Link href="/dashboard/access">{t("Campus access", "క్యాంపస్ అనుమతులు", "कैंपस अनुमतियाँ")}</Link>
      </nav>
    </div>
  );
}
