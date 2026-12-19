import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSessionUser, getServiceClient } from "@/backend/auth/server";
import { can } from "@/shared/auth/roles";
import { LayoutGrid, BarChart3, GraduationCap, IndianRupee } from "@/frontend/components/ui/icons";
import { SectionCard, StatTile, EmptyState, ProgressBar, type Tone } from "@/frontend/components/dashboard/ui";
import { pageLanguage } from "@/backend/i18n/page";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Academics Overview | BVCITS",
  robots: { index: false, follow: false },
};

interface OverviewRow {
  department: string;
  study_year: number;
  section: string;
  student_count: number;
  avg_attendance_pct: number | null;
  students_with_published_results: number;
  fee_paid_pct: number | null;
}

function toneFor(pct: number | null): Tone {
  if (pct == null) return "neutral";
  if (pct >= 85) return "success";
  if (pct >= 75) return "warning";
  return "danger";
}

export default async function AcademicsOverviewPage() {
  const user = await getSessionUser();
  if (!user) return null;
  if (!can(user.role, "academics.manage")) notFound();
  const { lang, t } = await pageLanguage();

  // academics_overview is service-role-only, same lockdown as enquiry_inbox
  // and campaign_dashboard — reachable here only because this page's own
  // capability check IS the authorization boundary.
  const { data, error } = await getServiceClient().from("academics_overview").select("*");
  const rows = (data ?? []) as OverviewRow[];

  const totalStudents = rows.reduce((sum, r) => sum + r.student_count, 0);
  const weightedAttendance = rows.reduce((sum, r) => sum + (r.avg_attendance_pct ?? 0) * r.student_count, 0);
  const avgAttendance = totalStudents ? Math.round(weightedAttendance / totalStudents) : null;
  const totalWithResults = rows.reduce((sum, r) => sum + r.students_with_published_results, 0);

  return (
    <div lang={lang} className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy">{t("Academics overview", "విద్యా వివరాల అవలోకనం", "शैक्षणिक अवलोकन")}</h1>
        <p className="mt-1 text-sm text-ink-muted">{t("Attendance, results and fee status across every class section.", "ప్రతి తరగతి సెక్షన్‌లో హాజరు, ఫలితాలు, ఫీజు స్థితి.", "हर कक्षा सेक्शन की उपस्थिति, परिणाम और शुल्क स्थिति।")}</p>
      </div>

      {error && (
        <p role="alert" className="rounded-md border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">
          {t("Could not load the overview. Try again shortly.", "అవలోకనం లోడ్ కాలేదు. కాసేపటి తర్వాత ప్రయత్నించండి.", "अवलोकन लोड नहीं हुआ। थोड़ी देर बाद प्रयास करें।")}
        </p>
      )}

      {!error && rows.length === 0 ? (
        <EmptyState icon={<LayoutGrid className="h-8 w-8" />} text={t("No active students on record yet.", "ఇంకా క్రియాశీల విద్యార్థులు నమోదు కాలేదు.", "अभी कोई सक्रिय विद्यार्थी दर्ज नहीं है।")} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatTile icon={<LayoutGrid className="h-5 w-5" />} label={t("Students", "విద్యార్థులు", "विद्यार्थी")} value={String(totalStudents)} hint={t(`${rows.length} class sections`, `${rows.length} తరగతి సెక్షన్లు`, `${rows.length} कक्षा सेक्शन`)} />
            <StatTile
              icon={<BarChart3 className="h-5 w-5" />}
              label={t("Average attendance", "సగటు హాజరు", "औसत उपस्थिति")}
              value={avgAttendance != null ? `${avgAttendance}%` : "—"}
              tone={toneFor(avgAttendance)}
              delayMs={60}
            />
            <StatTile
              icon={<GraduationCap className="h-5 w-5" />}
              label={t("Results published", "ప్రచురించిన ఫలితాలు", "प्रकाशित परिणाम")}
              value={String(totalWithResults)}
              hint={t("students with at least one published result", "కనీసం ఒక ఫలితం ప్రచురించిన విద్యార్థులు", "कम से कम एक प्रकाशित परिणाम वाले विद्यार्थी")}
              delayMs={120}
            />
          </div>

          <SectionCard title={t("By class section", "తరగతి సెక్షన్ వారీగా", "कक्षा सेक्शन के अनुसार")} icon={<LayoutGrid className="h-4 w-4" />}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[42rem] text-left text-sm">
                <thead className="border-b border-surface-border text-xs uppercase tracking-wide text-ink-muted">
                  <tr>
                    <th scope="col" className="py-2 pr-3">{t("Class", "తరగతి", "कक्षा")}</th>
                    <th scope="col" className="px-3 py-2 text-right">{t("Students", "విద్యార్థులు", "विद्यार्थी")}</th>
                    <th scope="col" className="px-3 py-2">{t("Attendance", "హాజరు", "उपस्थिति")}</th>
                    <th scope="col" className="px-3 py-2 text-right">{t("Results published", "ప్రచురించిన ఫలితాలు", "प्रकाशित परिणाम")}</th>
                    <th scope="col" className="py-2 pl-3 text-right">{t("Fees paid", "చెల్లించిన ఫీజులు", "भुगतान किया शुल्क")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={`${row.department}-${row.study_year}-${row.section}`} className="border-b border-surface-border last:border-0">
                      <td className="py-2.5 pr-3 font-medium text-navy">
                        {row.department} · {t("Y", "సం", "वर्ष")}{row.study_year} · {row.section}
                      </td>
                      <td className="px-3 py-2.5 text-right text-ink-muted">{row.student_count}</td>
                      <td className="w-40 px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          <div className="w-24">
                            <ProgressBar percent={row.avg_attendance_pct ?? 0} tone={toneFor(row.avg_attendance_pct)} />
                          </div>
                          <span className="text-xs text-ink-muted">{row.avg_attendance_pct != null ? `${row.avg_attendance_pct}%` : "—"}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right text-ink-muted">{row.students_with_published_results}</td>
                      <td className="py-2.5 pl-3 text-right text-ink-muted">
                        <span className="inline-flex items-center gap-1">
                          <IndianRupee className="h-3.5 w-3.5" />
                          {row.fee_paid_pct != null ? `${row.fee_paid_pct}%` : "—"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </>
      )}
    </div>
  );
}
