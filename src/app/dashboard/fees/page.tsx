import type { Metadata } from "next";
import { createClient, getSessionUser } from "@/backend/auth/server";
import { IndianRupee, Wallet, AlertTriangle } from "@/frontend/components/ui/icons";
import { SectionCard, StatTile, Chip, EmptyState, type Tone } from "@/frontend/components/dashboard/ui";
import { pageLanguage, type Translate } from "@/backend/i18n/page";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Fees | BVCITS",
  robots: { index: false, follow: false },
};

interface InvoiceRow {
  id: string;
  academic_year: string;
  term: string;
  description: string;
  amount: number;
  paid_amount: number;
  due_date: string;
  status: "due" | "paid" | "overdue" | "waived" | "partial";
}

function statusTone(status: InvoiceRow["status"]): Tone {
  if (status === "paid" || status === "waived") return "success";
  if (status === "overdue") return "danger";
  if (status === "partial") return "warning";
  return "neutral";
}

function statusLabel(status: InvoiceRow["status"], t: Translate): string {
  return {
    due: t("Due", "చెల్లించాలి", "देय"),
    paid: t("Paid", "చెల్లించారు", "भुगतान हो गया"),
    overdue: t("Overdue", "గడువు మీరింది", "समय सीमा पार"),
    waived: t("Waived", "మినహాయింపు", "माफ़"),
    partial: t("Partly paid", "పాక్షికంగా చెల్లించారు", "आंशिक भुगतान"),
  }[status];
}

function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount);
}

export default async function FeesPage() {
  const user = await getSessionUser();
  if (!user) return null;
  const { lang, t, loc } = await pageLanguage();

  if (user.role !== "student") {
    return <EmptyState icon={<IndianRupee className="h-8 w-8" />} text={t("Fee status is shown for student accounts.", "ఫీజు వివరాలు విద్యార్థి ఖాతాలకు మాత్రమే చూపబడతాయి.", "शुल्क की स्थिति केवल विद्यार्थी खातों के लिए दिखती है।")} />;
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("fee_invoices")
    .select("id, academic_year, term, description, amount, paid_amount, due_date, status")
    .eq("student_id", user.id)
    .order("due_date", { ascending: false });

  const rows = (data ?? []) as InvoiceRow[];
  const outstanding = rows
    .filter((r) => r.status === "due" || r.status === "overdue" || r.status === "partial")
    .reduce((sum, r) => sum + (r.amount - r.paid_amount), 0);
  const overdueCount = rows.filter((r) => r.status === "overdue").length;
  const totalPaid = rows.reduce((sum, r) => sum + r.paid_amount, 0);

  return (
    <div lang={lang} className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy">{t("Fees", "ఫీజులు", "शुल्क")}</h1>
        <p className="mt-1 text-sm text-ink-muted">{t("Invoices raised by the accounts office and their payment status.", "ఖాతాల విభాగం జారీ చేసిన బిల్లులు, వాటి చెల్లింపు స్థితి.", "लेखा कार्यालय के बिल और उनके भुगतान की स्थिति।")}</p>
      </div>

      {error && (
        <p role="alert" className="rounded-md border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">
          {t("Could not load fee records. Try again shortly.", "ఫీజు వివరాలు లోడ్ కాలేదు. కాసేపటి తర్వాత ప్రయత్నించండి.", "शुल्क रिकॉर्ड लोड नहीं हो सके। थोड़ी देर बाद प्रयास करें।")}
        </p>
      )}

      {!error && rows.length === 0 ? (
        <EmptyState icon={<IndianRupee className="h-8 w-8" />} text={t("No fee invoices have been raised yet.", "ఇంకా ఫీజు బిల్లులు జారీ కాలేదు.", "अभी तक कोई शुल्क बिल जारी नहीं हुआ है।")} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatTile
              icon={<AlertTriangle className="h-5 w-5" />}
              label={t("Outstanding", "బకాయి", "बकाया")}
              value={formatINR(outstanding)}
              tone={outstanding > 0 ? (overdueCount ? "danger" : "warning") : "success"}
              hint={overdueCount ? t(`${overdueCount} overdue`, `${overdueCount} గడువు మీరినవి`, `${overdueCount} समय सीमा पार`) : undefined}
            />
            <StatTile icon={<Wallet className="h-5 w-5" />} label={t("Paid to date", "ఇప్పటివరకు చెల్లించినది", "अब तक भुगतान")} value={formatINR(totalPaid)} tone="success" delayMs={60} />
            <StatTile icon={<IndianRupee className="h-5 w-5" />} label={t("Invoices", "బిల్లులు", "बिल")} value={String(rows.length)} delayMs={120} />
          </div>

          <SectionCard title={t("Invoice history", "బిల్లుల చరిత్ర", "बिलों का इतिहास")} icon={<IndianRupee className="h-4 w-4" />}>
            <ul className="divide-y divide-surface-border">
              {rows.map((invoice) => (
                <li key={invoice.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium text-navy">{invoice.description}</p>
                    <p className="text-xs text-ink-muted">
                      {invoice.term} · {invoice.academic_year} · {t("Due", "గడువు", "देय तिथि")}{" "}
                      {new Date(invoice.due_date).toLocaleDateString(loc, { day: "2-digit", month: "short", year: "numeric" })}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-semibold text-navy">{formatINR(invoice.amount)}</span>
                    <Chip tone={statusTone(invoice.status)}>{statusLabel(invoice.status, t)}</Chip>
                  </div>
                </li>
              ))}
            </ul>
          </SectionCard>
        </>
      )}
    </div>
  );
}
