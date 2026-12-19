import { LanguagePicker, Tour } from "@/components/bridge/Controls";
import { bridgeActor } from "@/lib/bridge/permissions";
import { bridgeLang } from "@/lib/bridge/server";
import { roleLabel, tri } from "@/lib/bridge/shared";
import "./portal.css";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { ReactNode } from "react";
import { getSessionUser } from "@/lib/auth/server";
import { ROLE_LABELS, ROLE_PORTAL, can } from "@/lib/auth/roles";
import { SignOutButton } from "@/components/auth/SignOutButton";
import {
  LayoutGrid,
  Bell,
  Briefcase,
  User as UserIcon,
  IndianRupee,
  BarChart3,
  CalendarClock,
  GraduationCap,
  ClipboardCheck,
  Search,
  Sparkles,
  Users,
  MessageSquare,
  FileText,
  FileSpreadsheet,
  Award,
} from "@/components/ui/icons";
import BvcitsAssistantLauncher from "@/components/chat/BvcitsAssistantLauncher";

type IconComponent = typeof LayoutGrid;
interface NavItem {
  href: string;
  label: string;
  icon: IconComponent;
}

export const dynamic = "force-dynamic";

/**
 * The middleware already blocked anonymous requests, but this re-check is not
 * redundant: middleware only proves a valid token exists, while getSessionUser
 * also confirms the profile still exists and the account is still active. An
 * admin who deactivates someone must not have to wait for their token to lapse.
 */
export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/dashboard");

  const lang = await bridgeLang();
  const actor = bridgeActor(user);
  const department = actor?.department ?? user.department;
  const t = (en: string, te: string, hi: string) => tri(lang,en,te,hi);
  const nav: NavItem[] = [
    { href: "/dashboard", label: t("Overview", "అవలోకనం", "अवलोकन"), icon: LayoutGrid },
    { href: "/dashboard/announcements", label: t("Announcements", "ప్రకటనలు", "घोषणाएँ"), icon: Bell },
  ];

  if (actor) nav.splice(1,0,{href: "/dashboard#campusbridge", label: "CampusBridge", icon: Sparkles});

  // Personal academic records exist only for students — a parent, recruiter or
  // staff member has no attendance/timetable/results/fees rows of their own,
  // so these are a role check, not a capability. RLS is the real boundary
  // regardless (see 0007_student_records.sql); this only decides the nav.
  if (user.role === "student") {
    nav.push(
      { href: "/dashboard/attendance", label: t("Attendance", "హాజరు", "उपस्थिति"), icon: BarChart3 },
      { href: "/dashboard/timetable", label: t("Timetable", "సమయ పట్టిక", "समय सारणी"), icon: CalendarClock },
      { href: "/dashboard/results", label: t("Results", "ఫలితాలు", "परिणाम"), icon: GraduationCap },
      { href: "/dashboard/fees", label: t("Fees", "ఫీజులు", "शुल्क"), icon: IndianRupee },
      { href: "/dashboard/resume", label: t("Resume", "రెజ్యూమే", "रिज़्यूमे"), icon: FileText }
    );
  }

  nav.push({ href: "/dashboard/opportunities", label: t("Opportunities", "అవకాశాలు", "अवसर"), icon: Briefcase });
  if (can(user.role, "opportunities.moderate")) {
    nav.push({ href: "/dashboard/opportunities/agent", label: t("Opportunities Agent", "అవకాశాల ఏజెంట్", "अवसर एजेंट"), icon: Sparkles });
  }

  if (can(user.role, "academics.record")) nav.push({ href: "/dashboard/classes", label: t("My Classes", "నా తరగతులు", "मेरी कक्षाएँ"), icon: ClipboardCheck });
  if (can(user.role, "academics.manage")) nav.push({ href: "/dashboard/academics", label: t("Academics", "విద్యా వివరాలు", "शैक्षणिक"), icon: BarChart3 });
  if (can(user.role, "enquiries.read")) nav.push({ href: "/dashboard/enquiries", label: t("Enquiries", "విచారణలు", "पूछताछ"), icon: Search });
  if (can(user.role, "assistant.insights")) nav.push({ href: "/dashboard/insights", label: t("Assistant Insights", "సహాయకుడి విశ్లేషణ", "सहायक विश्लेषण"), icon: MessageSquare });
  if (can(user.role, "users.manage")) nav.push({ href: "/dashboard/users", label: t("Users", "వినియోగదారులు", "उपयोगकर्ता"), icon: Users });
  if (can(user.role, "results.publish")) nav.push({ href: "/admin/results", label: t("Results Upload", "ఫలితాలు అప్‌లోడ్", "परिणाम अपलोड"), icon: FileSpreadsheet });
  if (can(user.role, "marketing.studio")) nav.push({ href: "/admin/marketing-studio", label: t("Marketing Studio Agent", "మార్కెటింగ్ స్టూడియో", "मार्केटिंग स्टूडियो"), icon: Sparkles });
  if (can(user.role, "certificates.generate")) nav.push({ href: "/dashboard/certificates", label: t("Certificates", "ధ్రువపత్రాలు", "प्रमाणपत्र"), icon: Award });

  nav.push({ href: "/dashboard/profile", label: t("My Profile", "నా ప్రొఫైల్", "मेरी प्रोफ़ाइल"), icon: UserIcon });

  return (
    <div lang={lang} className="campus-portal min-h-screen bg-surface-subtle">
      <header className="border-b border-surface-border bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4">
          <div>
            <Link href="/" className="text-lg font-bold text-navy">
              BVCITS
            </Link>
            <p className="text-xs text-ink-muted">
              {user.fullName ?? user.email} ·{" "}
              <span className="font-semibold text-crimson">{actor ? roleLabel(actor.role,lang) : ROLE_LABELS[user.role]}</span>
              {department && ` · ${department}`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {actor && <><LanguagePicker lang={lang} /><Tour key={actor.id+actor.role} role={actor.role} lang={lang} userId={actor.id} /></>}
            <Link
              href={ROLE_PORTAL[user.role]}
              className="text-sm font-medium text-ink-muted hover:text-crimson"
            >
              {t("My portal","నా పోర్టల్","मेरा पोर्टल")}
            </Link>
            <SignOutButton failed={t("Sign-out failed. Try again.","నిష్క్రమణ విఫలమైంది. మళ్ళీ ప్రయత్నించండి.","साइन आउट नहीं हुआ। फिर प्रयास करें।")} label={t("Sign out","నిష్క్రమించండి","साइन आउट")} pending={t("Signing out…","నిష్క్రమిస్తున్నారు…","साइन आउट हो रहा है…")} />
          </div>
        </div>

        <nav aria-label={t("Dashboard","డాష్‌బోర్డ్","डैशबोर्ड")} className="mx-auto max-w-6xl overflow-x-auto px-4">
          <ul className="flex flex-wrap gap-1 pb-2">
            {nav.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-ink-muted transition hover:bg-surface-subtle hover:text-crimson"
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-8">{children}</div>
      {/* The same campus assistant as the public site; "Ask CampusBridge" opens it. */}
      <BvcitsAssistantLauncher bubble={false} label={t("AI assistant","AI సహాయకుడు","AI सहायक")} />
    </div>
  );
}
