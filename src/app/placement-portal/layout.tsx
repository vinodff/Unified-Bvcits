import type { ReactNode } from "react";
import { getSessionUser } from "@/backend/auth/server";
import { can } from "@/shared/auth/roles";
import { canAttemptExam } from "@/shared/placement/attempt-access";
import { PortalShell } from "@/frontend/components/placement/PortalShell";
import { pageLanguage } from "@/backend/i18n/page";

export const dynamic = "force-dynamic";

/**
 * Placement Portal shell. Signed-in users get role-aware nav; anonymous
 * visitors see the public landing only. The nav itself (and whether to show
 * it at all) is decided in PortalShell, a client component, because it needs
 * to know the current route to hide everything during an active exam.
 */
export default async function PlacementPortalLayout({ children }: { children: ReactNode }) {
  const user = await getSessionUser();
  const { lang, t } = await pageLanguage();

  // One entry per destination: "Exam Dashboard" and "My Exams" used to point at the same page.
  const nav: { href: string; label: string }[] = [];
  if (user && canAttemptExam(user.role)) nav.push({ href: "/placement-portal/exams", label: user.role === "student" ? t("My Exams", "నా పరీక్షలు", "मेरी परीक्षाएँ") : t("Exam Dashboard", "పరీక్షల డాష్‌బోర్డ్", "परीक्षा डैशबोर्ड") });
  if (user && can(user.role, "exams.create")) nav.push({ href: "/placement-portal/admin", label: t("Admin Console", "అడ్మిన్ కన్సోల్", "एडमिन कंसोल") });
  if (user && can(user.role, "exams.review")) {
    nav.push({ href: "/placement-portal/review", label: t("Review Workspace", "సమీక్ష వర్క్‌స్పేస్", "समीक्षा वर्कस्पेस") });
    nav.push({ href: "/placement-portal/analytics", label: t("Analytics", "విశ్లేషణ", "विश्लेषण") });
  }

  return (
    <PortalShell isSignedIn={Boolean(user)} role={user?.role ?? null} nav={nav} lang={lang}>
      {children}
    </PortalShell>
  );
}
