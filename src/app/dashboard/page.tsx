import { BridgeCards } from "@/frontend/components/bridge/Cards";
import { CircularSummary } from "./circulars/summary";
import { legacyCards, portalLink } from "@/backend/bridge/legacy";
import { bridgeActor } from "@/backend/bridge/permissions";
import { bridgeLang, getBridgeAlerts } from "@/backend/bridge/server";
import { locale, roleLabel, tri } from "@/shared/bridge/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { getSessionUser, createClient } from "@/backend/auth/server";
import { ROLE_LABELS, ROLE_PORTAL } from "@/shared/auth/roles";
import { portalBySlug } from "@/shared/data/portals";
import {
  Bell,
  BarChart3,
  ArrowRight,
  GraduationCap,
  IndianRupee,
  Briefcase,
  Clock,
  ClipboardCheck,
  FileText,
} from "@/frontend/components/ui/icons";
import { AccessTile, SectionCard, Chip } from "@/frontend/components/dashboard/ui";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dashboard | BVCITS",
  robots: { index: false, follow: false },
};

function formatTime(value: string): string {
  const [h, m] = value.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${period}`;
}

function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount);
}

interface StudentSnapshot {
  attendancePct: number | null;
  attended: number;
  classes: number;
  cgpa: number | null;
  credits: number;
  feesDue: number | null;
  outstandingInvoices: number;
  nextClass: { subjectName: string; day: number; startTime: string } | null;
}

function SummaryLink({ href, icon: Icon, label, value, hint, color }: {
  href: string;
  icon: typeof Clock;
  label: string;
  value: string;
  hint: string;
  color: string;
}) {
  return <Link href={href} className="student-metric group">
    <span className="flex items-center gap-2 text-sm font-semibold text-ink">
      <span className={`metric-icon ${color}`}><Icon size={18} aria-hidden /></span>
      {label}
      <ArrowUpRight size={16} aria-hidden className="ml-auto shrink-0 text-stone-500 group-hover:text-amber-800" />
    </span>
    <span className="metric-value">{value}</span>
    <span className="text-xs leading-5 text-ink-muted">{hint}</span>
  </Link>;
}

/** Everything the student stat row needs, in as few round trips as the RLS
 * scoping allows. Each query already returns only this student's own rows. */
async function loadStudentSnapshot(
  supabase: Awaited<ReturnType<typeof createClient>>,
  studentId: string,
  department: string | null
): Promise<StudentSnapshot> {
  const [attendanceRes, resultsRes, feesRes, profileRes] = await Promise.all([
    supabase.from("attendance_records").select("status").eq("student_id", studentId),
    supabase.from("semester_results").select("grade_point, subjects(credits)").eq("student_id", studentId).eq("published", true),
    supabase.from("fee_invoices").select("amount, paid_amount, status").eq("student_id", studentId),
    supabase.from("profiles").select("study_year, section").eq("id", studentId).maybeSingle(),
  ]);

  const attendanceRows = attendanceRes.data ?? [];
  const attended = attendanceRows.filter(r => r.status === "present" || r.status === "late").length;
  const attendancePct = attendanceRows.length
    ? Math.round((attended / attendanceRows.length) * 100)
    : null;

  type ResultJoinRow = { grade_point: number | null; subjects: { credits: number } | { credits: number }[] | null };
  const resultRows = (resultsRes.data ?? []) as unknown as ResultJoinRow[];
  let creditSum = 0;
  let pointSum = 0;
  for (const row of resultRows) {
    const subject = Array.isArray(row.subjects) ? row.subjects[0] : row.subjects;
    if (!subject || row.grade_point == null) continue;
    creditSum += subject.credits;
    pointSum += subject.credits * row.grade_point;
  }
  const cgpa = creditSum ? pointSum / creditSum : null;

  const outstanding = (feesRes.data ?? []).filter(f => ["due", "overdue", "partial"].includes(f.status));
  const feesDue = feesRes.error ? null : outstanding.reduce((sum, f) => sum + (f.amount - f.paid_amount), 0);

  let nextClass: StudentSnapshot["nextClass"] = null;
  const profile = profileRes.data;
  if (department && profile?.study_year && profile.section) {
    // Timetable slots use Indian local time even if the server runs in UTC.
    const campusNow = new Date(Date.now() + 330 * 60_000);
    const isoDay = campusNow.getUTCDay() || 7;
    const nowTime = campusNow.toISOString().slice(11, 19);

    const { data: slots } = await supabase
      .from("timetable_slots")
      .select("day_of_week, start_time, subjects(name)")
      .eq("department", department)
      .eq("study_year", profile.study_year)
      .eq("section", profile.section)
      .order("day_of_week")
      .order("start_time");

    type SlotRow = { day_of_week: number; start_time: string; subjects: { name: string } | { name: string }[] | null };
    const rows = (slots ?? []) as unknown as SlotRow[];
    // Today's remaining classes first, then wrap to the earliest class on the
    // next day that has one — a Saturday-afternoon visit should still surface
    // Monday morning's first class rather than showing nothing.
    const upcoming =
      rows.find((r) => r.day_of_week === isoDay && r.start_time > nowTime) ??
      rows.find((r) => r.day_of_week > isoDay) ??
      rows[0];

    if (upcoming) {
      const subject = Array.isArray(upcoming.subjects) ? upcoming.subjects[0] : upcoming.subjects;
      nextClass = { subjectName: subject?.name ?? "Class", day: upcoming.day_of_week, startTime: upcoming.start_time };
    }
  }

  return { attendancePct, attended, classes: attendanceRows.length, cgpa, credits: creditSum,
    feesDue, outstandingInvoices: outstanding.length, nextClass };
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) return null; // layout already redirected

  // Set by the middleware capability gate, so a bounced user is told why
  // instead of silently landing back on the overview.
  const { denied } = await searchParams;
  const lang = await bridgeLang();
  const t = (en: string, te: string, hi: string) => tri(lang,en,te,hi);
  const actor = bridgeActor(user);
  const department = actor?.department ?? user.department;
  const label = actor ? roleLabel(actor.role,lang) : ROLE_LABELS[user.role];
  const reminders = actor?.role === "student" ? (await getBridgeAlerts()).length : 0;

  const supabase = await createClient();

  // RLS decides what comes back — no role filtering in this query. A student
  // and a parent run the identical statement and get different rows.
  const { data: announcements } = await supabase
    .from("announcements")
    .select("id, title, body, publish_at, pinned")
    .order("pinned", { ascending: false })
    .order("publish_at", { ascending: false })
    .limit(5);

  const snapshot = user.role === "student" ? await loadStudentSnapshot(supabase, user.id, user.department) : null;
  const nextClass = snapshot?.nextClass;
  const classDay = nextClass && ["", t("Mon","సోమ","सोम"), t("Tue","మంగళ","मंगल"), t("Wed","బుధ","बुध"),
    t("Thu","గురు","गुरु"), t("Fri","శుక్ర","शुक्र"), t("Sat","శని","शनि"), t("Sun","ఆది","रवि")][nextClass.day];

  const portal = portalBySlug.get(ROLE_PORTAL[user.role].replace("/", ""));
  const quickLinks = portal?.actions.slice(0, 4).map(action => portalLink(action, lang)) ?? [];
  const allCards = legacyCards(user.role, lang);
  const agentCards = allCards.filter((c) => c.isAgent);
  const standardTools = allCards.filter((c) => !c.isAgent);

  return (
    <div className="space-y-8">
      {denied && (
        <p
          role="alert"
          className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
        >
          {t("Access restricted for your role","మీ పాత్రకు అనుమతి లేదు","आपकी भूमिका को अनुमति नहीं है")} ·{" "}
          <strong>{label}</strong>.
        </p>
      )}

      <section className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy">
            {t("Welcome","స్వాగతం","स्वागत है")}{user.fullName ? `, ${user.fullName.split(" ")[0]}` : ""}
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            {t("Signed in as","మీ పాత్ర","आपकी भूमिका")} <strong>{label}</strong>
            {department && ` · ${department}`}.
          </p>
        </div>
        {reminders > 0 && <Link href="/dashboard/alerts" className="student-deadlines">
          <Bell size={17} aria-hidden className="shrink-0" />
          <span>{t(reminders === 1 ? "1 opportunity closes within 3 days" : `${reminders} opportunities close within 3 days`,
            `3 రోజుల్లో ముగిసే అవకాశాలు · ${reminders}`, `3 दिन में बंद होने वाले अवसर · ${reminders}`)}</span>
          <ArrowRight size={16} aria-hidden className="ml-auto shrink-0" />
        </Link>}
      </section>

      {snapshot && (
        <section aria-labelledby="snapshot-heading">
          <h2 id="snapshot-heading" className="sr-only">{t("Your snapshot","మీ వివరాలు","आपका विवरण")}</h2>
          <div className="student-metrics">
            <SummaryLink href="/dashboard/attendance" icon={BarChart3}
              label={t("Attendance", "హాజరు", "उपस्थिति")}
              value={snapshot.attendancePct != null ? `${snapshot.attendancePct}%` : "—"}
              hint={snapshot.classes ? t(`${snapshot.attended} of ${snapshot.classes} classes`, `${snapshot.classes} తరగతుల్లో ${snapshot.attended}`, `${snapshot.classes} में से ${snapshot.attended} कक्षाएँ`)
                : t("View attendance","హాజరు చూడండి","उपस्थिति देखें")}
              color={snapshot.attendancePct != null && snapshot.attendancePct < 75 ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-800"}
            />
            <SummaryLink href="/dashboard/results" icon={GraduationCap}
              label="CGPA"
              value={snapshot.cgpa != null ? snapshot.cgpa.toFixed(2) : "—"}
              hint={snapshot.credits ? t(`${snapshot.credits} graded credits`, `${snapshot.credits} క్రెడిట్లు`, `${snapshot.credits} क्रेडिट`)
                : t("View results","ఫలితాలు చూడండి","परिणाम देखें")}
              color="bg-amber-50 text-amber-800"
            />
            <SummaryLink href="/dashboard/timetable" icon={Clock}
              label={t("Next class", "తదుపరి తరగతి", "अगली कक्षा")}
              value={nextClass ? formatTime(nextClass.startTime) : "—"}
              hint={nextClass ? `${classDay} · ${nextClass.subjectName}` : t("View timetable","సమయ పట్టిక","समय सारणी देखें")}
              color="bg-sky-50 text-sky-800"
            />
            <SummaryLink href="/dashboard/fees" icon={IndianRupee}
              label={t("Fees due", "బకాయి ఫీజు", "बकाया शुल्क")}
              value={snapshot.feesDue == null ? "—" : formatINR(snapshot.feesDue)}
              hint={snapshot.feesDue == null ? t("View invoices","బిల్లులు చూడండి","बिल देखें")
                : snapshot.outstandingInvoices ? t(snapshot.outstandingInvoices === 1 ? "1 open invoice" : `${snapshot.outstandingInvoices} open invoices`,
                  `బకాయి బిల్లులు · ${snapshot.outstandingInvoices}`, `बकाया बिल · ${snapshot.outstandingInvoices}`)
                : t("No outstanding invoices","బకాయి బిల్లులు లేవు","कोई बकाया बिल नहीं")}
              color={snapshot.feesDue ? "bg-orange-50 text-orange-800" : "bg-stone-100 text-stone-700"}
            />
          </div>
        </section>
      )}

      {actor && <CircularSummary actor={actor} lang={lang} />}
      {actor && actor.role !== "student" && <BridgeCards role={actor.role} lang={lang} />}

      {user.role === "student" && (
        <section aria-labelledby="quick-access-heading">
          <h2 id="quick-access-heading" className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-muted">
            {t("Quick links","త్వరిత లింకులు","त्वरित लिंक")}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <AccessTile href="/dashboard/opportunities" icon={<Briefcase className="h-5 w-5" />} label={t("Opportunities", "అవకాశాలు", "अवसर")} description={t("Internships and hackathons for you", "మీ కోసం ఇంటర్న్‌షిప్‌లు, హ్యాకథాన్‌లు", "आपके लिए इंटर्नशिप और हैकथॉन")} delayMs={160} />
            <AccessTile href="/dashboard/resume" icon={<FileText className="h-5 w-5" />} label={t("Resume Optimizer", "రెజ్యూమే సవరణ", "रिज़्यूमे सुधार")} description={t("Rewrite your resume to match any job description", "ఉద్యోగానికి తగిన రెజ్యూమే తయారు చేయండి", "नौकरी के अनुसार रिज़्यूमे बदलें")} delayMs={180} />
            <AccessTile href="/placement-portal/exams" icon={<ClipboardCheck className="h-5 w-5" />} label={t("Placement Prep", "ఉద్యోగ సన్నద్ధత", "प्लेसमेंट तैयारी")} description={t("AI-predicted exam papers, faculty-approved", "అధ్యాపకులు ఆమోదించిన నమూనా పరీక్షలు", "शिक्षक द्वारा स्वीकृत अभ्यास परीक्षाएँ")} delayMs={200} />
            <AccessTile href="/dashboard/announcements" icon={<Bell className="h-5 w-5" />} label={t("Announcements", "ప్రకటనలు", "घोषणाएँ")} description={t("Notices from your department and college", "మీ విభాగం, కళాశాల నోటీసులు", "विभाग और कॉलेज की सूचनाएँ")} delayMs={240} />
          </div>
        </section>
      )}

      {actor?.role === "student" && <BridgeCards role={actor.role} lang={lang} />}

      {/* AI Agents Suite Row */}
      {agentCards.length > 0 && (
        <section aria-labelledby="agents-heading" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-2.5 w-2.5 rounded-full bg-gold ring-4 ring-goldLight/40 animate-pulse" />
              <h2 id="agents-heading" className="font-display text-sm font-bold uppercase tracking-wider text-navy">
                {t("Autonomous AI Agents","ఏఐ ఏజెంట్లు","एआई एजेंट")}
              </h2>
            </div>
            <span className="rounded-full border border-gold/40 bg-goldLight/20 px-3 py-0.5 text-xs font-bold text-goldDark">
              {agentCards.length} {t("Autonomous Agents","ఏజెంట్లు","एजेंट")}
            </span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {agentCards.map((card) => (
              <Link
                key={card.href}
                href={card.href}
                className="group relative flex min-w-0 flex-col justify-between rounded-2xl border border-surface-border bg-gradient-to-br from-white via-white to-surface-subtle p-5 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-gold hover:shadow-lift"
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="min-w-0 font-display text-sm font-bold text-navy transition group-hover:text-goldDark">
                      {card.title}
                    </h3>
                    {card.badge && (
                      <span className="max-w-full rounded-full border border-gold/30 bg-goldLight/20 px-2 py-1 text-xs font-semibold text-amber-900">
                        {card.badge}
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-ink-soft">{card.body}</p>
                </div>
                <div className="mt-4 flex items-center gap-1.5 text-xs font-bold text-goldDark transition group-hover:translate-x-1">
                  <span>{t("Launch agent","ప్రారంభించండి","शुरू करें")}</span>
                  <span aria-hidden>→</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Standard Management & Admin Tools */}
      {standardTools.length > 0 && (
        <section aria-labelledby="tools-heading">
          <h2 id="tools-heading" className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-muted">
            {t("Management & Administrative Tools","నిర్వహణ సాధనాలు","प्रबंधन के साधन")}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {standardTools.map((card) => (
              <Link
                key={card.href}
                href={card.href}
                className="group rounded-xl border border-surface-border bg-white p-5 shadow-card transition hover:border-crimson hover:shadow-lg"
              >
                <h3 className="font-bold text-navy group-hover:text-crimson">{card.title}</h3>
                <p className="mt-1 text-sm text-ink-muted">{card.body}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      <SectionCard
        title={t("Latest announcements","తాజా ప్రకటనలు","नई घोषणाएँ")}
        icon={<Bell className="h-4 w-4" />}
        action={
          <Link href="/dashboard/announcements" className="text-sm font-semibold text-crimson hover:underline">
            {t("View all","అన్నీ చూడండి","सभी देखें")}
          </Link>
        }
      >
        {!announcements || announcements.length === 0 ? (
          <p className="rounded-xl border border-dashed border-surface-border bg-surface-subtle p-6 text-center text-sm text-ink-muted">
            {t("No announcements for you right now.","ప్రస్తుతం ప్రకటనలు లేవు.","अभी कोई घोषणा नहीं है।")}
          </p>
        ) : (
          <ul className="space-y-3">
            {announcements.map((a) => (
              <li key={a.id} className="rounded-xl border border-surface-border bg-surface-subtle p-4">
                <div className="flex items-start justify-between gap-4">
                  <h3 className="font-bold text-navy">{a.title}</h3>
                  {a.pinned && <Chip tone="gold">{t("Pinned","ముఖ్యం","महत्वपूर्ण")}</Chip>}
                </div>
                <p className="mt-1 line-clamp-3 whitespace-pre-line text-sm text-ink-muted">{a.body}</p>
                <p className="mt-2 text-xs text-ink-muted">
                  {new Date(a.publish_at).toLocaleDateString(locale(lang), { day: "numeric", month: "short", year: "numeric" })}
                </p>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      {user.role !== "student" && quickLinks.length > 0 && (
        <section aria-labelledby="portal-heading">
          <h2 id="portal-heading" className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-muted">
            {t("Quick links from your portal","పోర్టల్ లింకులు","पोर्टल लिंक")}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {quickLinks.map((action) => (
              <Link
                key={action.href}
                href={action.href}
                className="rounded-lg border border-surface-border bg-white p-4 text-sm transition hover:border-crimson"
              >
                <span className="font-semibold text-navy">{action.label}</span>
                <span className="mt-0.5 block text-ink-muted">{action.description}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
