import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { can } from "@/lib/auth/roles";
import { getServiceClient, getSessionUser } from "@/lib/auth/server";
import { isSupabaseAdminConfigured } from "@/lib/supabase/client";
import { SectionCard, StatTile } from "@/components/dashboard/ui";
import {
  ChevronLeft,
  ExternalLink,
  FileSpreadsheet,
  GraduationCap,
  ShieldAlert,
  UploadCloud,
  Users,
} from "@/components/ui/icons";
import BatchList, { type BatchRow } from "./batch-list";
import UploadPanel from "./upload-panel";
import { pageLanguage, type Translate } from "@/lib/i18n/page";
import type { Lang } from "@/lib/bridge/shared";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Results Upload | BVCITS Admin",
  robots: { index: false, follow: false },
};

/**
 * Bulk results publishing.
 *
 * Reads run on the service-role client: `result_students` holds dates of birth
 * and `results_batch_overview` is revoked from `authenticated` entirely, so
 * there is no user-session read path. That makes the capability check below the
 * real boundary — the middleware's own check (ROUTE_CAPABILITIES) runs first
 * and returns an honest status, this one protects the privileged reads.
 */
export default async function ResultsAdminPage() {
  const user = await getSessionUser();
  if (!user || !can(user.role, "results.publish")) notFound();
  const { lang, t } = await pageLanguage();

  if (!isSupabaseAdminConfigured()) {
    return (
      <Shell lang={lang} t={t}>
        <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          {t("The results portal needs", "ఫలితాల పోర్టల్‌కు", "परिणाम पोर्टल के लिए")} <code className="font-mono">SUPABASE_SECRET_KEY</code>{" "}
          <code className="font-mono">.env.local</code> {t("before sheets can be imported. See", "లో ఉండాలి. చూడండి", "में होना चाहिए। देखें")}{" "}
          <Link href="/docs" className="underline">
            docs/SUPABASE.md
          </Link>
          .
        </p>
      </Shell>
    );
  }

  const supabase = getServiceClient();

  const { data, error } = await supabase
    .from("results_batch_overview")
    .select(
      "id, title, status, academic_year, semester, exam_type, row_count, student_count, created_at, published_at, pass_rows, fail_rows, absent_rows, placeholder_dob_students"
    )
    .order("created_at", { ascending: false })
    .limit(100);

  // The overview view aggregates; source_filename and notes are not on it, so
  // they come from the base table in one extra round trip rather than by
  // widening a view that exists for the summary numbers.
  const { data: details } = await supabase
    .from("result_batches")
    .select("id, source_filename, notes")
    .order("created_at", { ascending: false })
    .limit(100);

  const detailById = new Map((details ?? []).map((row) => [row.id as string, row]));

  const batches: BatchRow[] = (data ?? []).map((row) => ({
    id: row.id as string,
    title: row.title as string,
    status: row.status as BatchRow["status"],
    academicYear: (row.academic_year as string | null) ?? null,
    semester: (row.semester as string | null) ?? null,
    examType: (row.exam_type as string | null) ?? null,
    sourceFilename: (detailById.get(row.id as string)?.source_filename as string | null) ?? null,
    notes: (detailById.get(row.id as string)?.notes as string | null) ?? null,
    rowCount: Number(row.row_count ?? 0),
    studentCount: Number(row.student_count ?? 0),
    createdAt: row.created_at as string,
    publishedAt: (row.published_at as string | null) ?? null,
    passRows: Number(row.pass_rows ?? 0),
    failRows: Number(row.fail_rows ?? 0),
    absentRows: Number(row.absent_rows ?? 0),
  }));

  const published = batches.filter((b) => b.status === "published");
  const totalStudents = await countStudents(supabase);

  return (
    <Shell lang={lang} t={t}>
      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {t("Could not load existing batches. Try again shortly.", "ఉన్న బ్యాచ్‌లు లోడ్ కాలేదు. కాసేపటి తర్వాత ప్రయత్నించండి.", "मौजूदा बैच लोड नहीं हुए। थोड़ी देर बाद प्रयास करें।")}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          icon={<FileSpreadsheet className="h-5 w-5" />}
          label={t("Live notifications", "ప్రస్తుత ప్రకటనలు", "सक्रिय सूचनाएँ")}
          value={String(published.length)}
          hint={t(`${batches.length} batch${batches.length === 1 ? "" : "es"} total`, `మొత్తం ${batches.length} బ్యాచ్‌లు`, `कुल ${batches.length} बैच`)}
          tone="gold"
        />
        <StatTile
          icon={<Users className="h-5 w-5" />}
          label={t("Students on file", "నమోదైన విద్యార్థులు", "दर्ज विद्यार्थी")}
          value={totalStudents.toLocaleString()}
          hint={t("Hall tickets that can sign in", "సైన్ ఇన్ చేయగల హాల్ టికెట్లు", "साइन इन कर सकने वाले हॉल टिकट")}
          delayMs={60}
        />
        <StatTile
          icon={<GraduationCap className="h-5 w-5" />}
          label={t("Published rows", "ప్రచురించిన వరుసలు", "प्रकाशित पंक्तियाँ")}
          value={published.reduce((sum, b) => sum + b.rowCount, 0).toLocaleString()}
          hint={t("Subject results students can see", "విద్యార్థులు చూడగల సబ్జెక్టు ఫలితాలు", "विद्यार्थी देख सकने वाले विषय परिणाम")}
          tone="success"
          delayMs={120}
        />
      </div>

      <SectionCard title={t("Upload a results sheet", "ఫలితాల షీట్ అప్‌లోడ్ చేయండి", "परिणाम शीट अपलोड करें")} icon={<UploadCloud className="h-4 w-4" />}>
        <UploadPanel lang={lang} />
      </SectionCard>

      <SectionCard
        title={t("Uploaded batches", "అప్‌లోడ్ చేసిన బ్యాచ్‌లు", "अपलोड किए गए बैच")}
        icon={<FileSpreadsheet className="h-4 w-4" />}
        action={
          <Link
            href="/students/results"
            target="_blank"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-crimson-700 hover:underline"
          >
            {t("Open student lookup", "విద్యార్థి శోధన తెరవండి", "विद्यार्थी खोज खोलें")}
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </Link>
        }
      >
        <BatchList batches={batches} lang={lang} />
      </SectionCard>

      <aside className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
        <h2 className="flex items-center gap-2 text-sm font-bold text-amber-900">
          <ShieldAlert className="h-4 w-4" aria-hidden />
          {t("What hall ticket lookup does and does not protect", "హాల్ టికెట్ శోధన ఏమి రక్షిస్తుంది, ఏమి రక్షించదు", "हॉल टिकट खोज क्या सुरक्षित करती है और क्या नहीं")}
        </h2>
        <ul className="mt-2 space-y-1.5 text-sm text-amber-900">
          <li>
            {t("Hall ticket numbers run in sequence, so this is a convenience gate, not a password. It is the same trade-off many university results portals make.",
              "హాల్ టికెట్ నంబర్లు వరుసగా ఉంటాయి, కాబట్టి ఇది సౌకర్యం కోసమే, పాస్‌వర్డ్ కాదు. చాలా విశ్వవిద్యాలయ ఫలితాల పోర్టళ్లు ఇలాగే చేస్తాయి.",
              "हॉल टिकट नंबर क्रम में होते हैं, इसलिए यह सुविधा के लिए है, पासवर्ड नहीं। कई विश्वविद्यालय परिणाम पोर्टल यही करते हैं।")}
          </li>
          <li>
            {t("The lookup is rate limited, and returns only the one student’s rows — there is no list to page through.",
              "శోధనకు పరిమితి ఉంది, ఒక విద్యార్థి వివరాలు మాత్రమే చూపుతుంది — జాబితా చూడలేరు.",
              "खोज की सीमा तय है और केवल एक विद्यार्थी की पंक्तियाँ दिखती हैं — कोई सूची नहीं।")}
          </li>
          <li>{t("Do not put anything in these sheets that should not be readable by someone with a hall ticket.", "హాల్ టికెట్ ఉన్నవారు చదవకూడని ఏదీ ఈ షీట్లలో పెట్టకండి.", "इन शीटों में ऐसा कुछ न डालें जो हॉल टिकट वाले को नहीं दिखना चाहिए।")}</li>
        </ul>
      </aside>
    </Shell>
  );
}

async function countStudents(supabase: ReturnType<typeof getServiceClient>): Promise<number> {
  const { count } = await supabase.from("result_students").select("hall_ticket_no", { count: "exact", head: true });
  return count ?? 0;
}

function Shell({ children, lang, t }: { children: React.ReactNode; lang: Lang; t: Translate }) {
  return (
    <div lang={lang} className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
      <header>
        {/*
          This page lives under /admin, outside the dashboard shell and its
          sidebar, so without this there is no way back to the rest of the
          dashboard except the browser's back button.
        */}
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted transition hover:text-crimson-700"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
          {t("Back to dashboard", "డాష్‌బోర్డ్‌కు తిరిగి", "डैशबोर्ड पर वापस")}
        </Link>
        <h1 className="mt-3 text-2xl font-bold text-navy">{t("Results upload", "ఫలితాల అప్‌లోడ్", "परिणाम अपलोड")}</h1>
        <p className="mt-1 max-w-3xl text-sm text-ink-muted">
          {t("Drop the examination branch’s spreadsheet in and it becomes a draft batch. Review the numbers, then publish — students then look their marks up at",
            "పరీక్షల విభాగం స్ప్రెడ్‌షీట్ వేస్తే అది ముసాయిదా బ్యాచ్ అవుతుంది. సంఖ్యలు సరిచూసి ప్రచురించండి — విద్యార్థులు హాల్ టికెట్ నంబర్‌తో",
            "परीक्षा विभाग की स्प्रेडशीट डालते ही वह मसौदा बैच बन जाती है। संख्याएँ जाँचकर प्रकाशित करें — विद्यार्थी हॉल टिकट नंबर से")}{" "}
          <span className="font-mono text-ink">/students/results</span>{" "}
          {t("with their hall ticket number. No student accounts required.", "లో తమ మార్కులు చూడవచ్చు. విద్యార్థి ఖాతాలు అవసరం లేదు.", "पर अंक देख सकते हैं। विद्यार्थी खाते ज़रूरी नहीं।")}
        </p>
      </header>
      {children}
    </div>
  );
}
