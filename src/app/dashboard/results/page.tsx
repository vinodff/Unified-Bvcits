import type { Metadata } from "next";
import { createClient, getSessionUser } from "@/backend/auth/server";
import { GraduationCap, Award, TrendingUp } from "@/frontend/components/ui/icons";
import { SectionCard, StatTile, Chip, EmptyState, type Tone } from "@/frontend/components/dashboard/ui";
import { Listen } from "@/frontend/components/bridge/Listen";
import { pageLanguage, type Translate } from "@/backend/i18n/page";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Results | BVCITS",
  robots: { index: false, follow: false },
};

interface ResultRow {
  id: string;
  semester: number;
  academic_year: string;
  internal_marks: number | null;
  external_marks: number | null;
  total_marks: number | null;
  max_marks: number;
  grade: string | null;
  grade_point: number | null;
  result_status: "pending" | "pass" | "fail" | "absent";
  subjects: { code: string; name: string; credits: number } | { code: string; name: string; credits: number }[] | null;
}

function one<T>(value: T | T[] | null): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function statusLabel(status: ResultRow["result_status"], t: Translate): string {
  return {
    pending: t("Pending", "పెండింగ్", "लंबित"),
    pass: t("Pass", "ఉత్తీర్ణత", "उत्तीर्ण"),
    fail: t("Fail", "అనుత్తీర్ణత", "अनुत्तीर्ण"),
    absent: t("Absent", "గైర్హాజరు", "अनुपस्थित"),
  }[status];
}

function statusTone(status: ResultRow["result_status"]): Tone {
  if (status === "pass") return "success";
  if (status === "fail") return "danger";
  if (status === "absent") return "warning";
  return "neutral";
}

export default async function ResultsPage() {
  const user = await getSessionUser();
  if (!user) return null;
  const { lang, t } = await pageLanguage();

  if (user.role !== "student") {
    return <EmptyState icon={<GraduationCap className="h-8 w-8" />} text={t("Results are shown for student accounts.", "ఫలితాలు విద్యార్థి ఖాతాలకు మాత్రమే చూపబడతాయి.", "परिणाम केवल विद्यार्थी खातों के लिए दिखते हैं।")} />;
  }

  const supabase = await createClient();
  // RLS already restricts this to the student's own PUBLISHED rows — an
  // unpublished result never reaches this query regardless of what's asked
  // for, so there is no risk of a half-entered mark showing up early.
  const { data, error } = await supabase
    .from("semester_results")
    .select(
      "id, semester, academic_year, internal_marks, external_marks, total_marks, max_marks, grade, grade_point, result_status, subjects(code, name, credits)"
    )
    .eq("student_id", user.id)
    .order("academic_year", { ascending: false })
    .order("semester", { ascending: false });

  const rows = (data ?? []) as unknown as ResultRow[];

  const byTerm = new Map<string, ResultRow[]>();
  for (const row of rows) {
    const key = `${row.academic_year}__${row.semester}`;
    const list = byTerm.get(key) ?? [];
    list.push(row);
    byTerm.set(key, list);
  }

  const terms = [...byTerm.entries()].map(([key, termRows]) => {
    const [academicYear, semester] = key.split("__");
    let creditSum = 0;
    let pointSum = 0;
    for (const row of termRows) {
      const subject = one(row.subjects);
      if (!subject || row.grade_point == null) continue;
      creditSum += subject.credits;
      pointSum += subject.credits * row.grade_point;
    }
    const sgpa = creditSum ? pointSum / creditSum : null;
    return { academicYear, semester: Number(semester), rows: termRows, sgpa, creditSum, pointSum };
  });

  const totalCredits = terms.reduce((sum, t) => sum + t.creditSum, 0);
  const totalPoints = terms.reduce((sum, t) => sum + t.pointSum, 0);
  const cgpa = totalCredits ? totalPoints / totalCredits : null;
  const backlogs = rows.filter((r) => r.result_status === "fail").length;
  // R5: the key result is read aloud in the selected language.
  const cgpaText = cgpa != null ? cgpa.toFixed(2) : "—";
  const sgpaText = terms[0]?.sgpa != null ? terms[0].sgpa.toFixed(2) : "—";
  const spoken = t(
    `Your CGPA is ${cgpaText}. Latest SGPA is ${sgpaText}. You have ${backlogs} active backlog${backlogs === 1 ? "" : "s"}.`,
    `మీ CGPA ${cgpaText}. తాజా SGPA ${sgpaText}. పెండింగ్ బ్యాక్‌లాగ్‌లు ${backlogs}.`,
    `आपका CGPA ${cgpaText} है। नवीनतम SGPA ${sgpaText} है। बकाया बैकलॉग ${backlogs} हैं।`,
  );

  return (
    <div lang={lang} className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy">{t("Results", "ఫలితాలు", "परिणाम")}</h1>
        <p className="mt-1 text-sm text-ink-muted">{t("Published semester results only — a result appears here once faculty publish it.", "ప్రచురించిన సెమిస్టర్ ఫలితాలు మాత్రమే. అధ్యాపకులు ప్రచురించిన తర్వాత ఇక్కడ కనిపిస్తాయి.", "केवल प्रकाशित सेमेस्टर परिणाम — शिक्षक प्रकाशित करते ही यहाँ दिखेंगे।")}</p>
        {rows.length > 0 && <div className="mt-3"><Listen lang={lang} text={spoken} /></div>}
      </div>

      {error && (
        <p role="alert" className="rounded-md border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">
          {t("Could not load results. Try again shortly.", "ఫలితాలు లోడ్ కాలేదు. కాసేపటి తర్వాత ప్రయత్నించండి.", "परिणाम लोड नहीं हो सके। थोड़ी देर बाद प्रयास करें।")}
        </p>
      )}

      {!error && rows.length === 0 ? (
        <EmptyState icon={<GraduationCap className="h-8 w-8" />} text={t("No results have been published yet.", "ఇంకా ఫలితాలు ప్రచురించలేదు.", "अभी तक कोई परिणाम प्रकाशित नहीं हुआ है।")} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatTile
              icon={<TrendingUp className="h-5 w-5" />}
              label="CGPA"
              value={cgpa != null ? cgpa.toFixed(2) : "—"}
              hint={t(`Across ${terms.length} semester${terms.length === 1 ? "" : "s"}`, `${terms.length} సెమిస్టర్లలో`, `${terms.length} सेमेस्टर में`)}
              tone="gold"
            />
            <StatTile
              icon={<Award className="h-5 w-5" />}
              label={t("Latest SGPA", "తాజా SGPA", "नवीनतम SGPA")}
              value={terms[0]?.sgpa != null ? terms[0].sgpa.toFixed(2) : "—"}
              hint={terms[0] ? `${t("Semester", "సెమిస్టర్", "सेमेस्टर")} ${terms[0].semester} · ${terms[0].academicYear}` : undefined}
              delayMs={60}
            />
            <StatTile
              icon={<GraduationCap className="h-5 w-5" />}
              label={t("Active backlogs", "పెండింగ్ బ్యాక్‌లాగ్‌లు", "बकाया बैकलॉग")}
              value={String(backlogs)}
              tone={backlogs ? "danger" : "success"}
              delayMs={120}
            />
          </div>

          {terms.map((term) => (
            <SectionCard
              key={`${term.academicYear}-${term.semester}`}
              title={`${t("Semester", "సెమిస్టర్", "सेमेस्टर")} ${term.semester} · ${term.academicYear}`}
              icon={<GraduationCap className="h-4 w-4" />}
              action={term.sgpa != null && <Chip tone="gold">SGPA {term.sgpa.toFixed(2)}</Chip>}
            >
              <div className="overflow-x-auto">
                <table className="w-full min-w-[36rem] text-left text-sm">
                  <thead className="border-b border-surface-border text-xs uppercase tracking-wide text-ink-muted">
                    <tr>
                      <th scope="col" className="py-2 pr-3">{t("Subject", "సబ్జెక్ట్", "विषय")}</th>
                      <th scope="col" className="px-3 py-2 text-right">{t("Internal", "అంతర్గత", "आंतरिक")}</th>
                      <th scope="col" className="px-3 py-2 text-right">{t("External", "బాహ్య", "बाह्य")}</th>
                      <th scope="col" className="px-3 py-2 text-right">{t("Total", "మొత్తం", "कुल")}</th>
                      <th scope="col" className="px-3 py-2">{t("Grade", "గ్రేడ్", "ग्रेड")}</th>
                      <th scope="col" className="py-2 pl-3 text-right">{t("Status", "స్థితి", "स्थिति")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {term.rows.map((row) => {
                      const subject = one(row.subjects);
                      return (
                        <tr key={row.id} className="border-b border-surface-border last:border-0">
                          <td className="py-2.5 pr-3 font-medium text-navy">
                            {subject ? `${subject.code} — ${subject.name}` : t("Subject removed", "సబ్జెక్ట్ తొలగించబడింది", "विषय हटाया गया")}
                          </td>
                          <td className="px-3 py-2.5 text-right text-ink-muted">{row.internal_marks ?? "—"}</td>
                          <td className="px-3 py-2.5 text-right text-ink-muted">{row.external_marks ?? "—"}</td>
                          <td className="px-3 py-2.5 text-right font-semibold text-navy">
                            {row.total_marks ?? "—"} <span className="text-ink-faint">/ {row.max_marks}</span>
                          </td>
                          <td className="px-3 py-2.5 text-ink">{row.grade ?? "—"}</td>
                          <td className="py-2.5 pl-3 text-right">
                            <Chip tone={statusTone(row.result_status)}>{statusLabel(row.result_status, t)}</Chip>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          ))}
        </>
      )}
    </div>
  );
}
