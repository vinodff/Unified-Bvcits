"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import type { UserRole } from "@/shared/auth/roles";
import { userRoleName } from "@/backend/i18n/roles";
import type { Lang } from "@/shared/bridge/shared";
import { tri } from "@/shared/bridge/shared";
import { LangProvider } from "@/frontend/components/i18n/lang-context";
import { LanguagePicker } from "@/frontend/components/bridge/Controls";
import { SignOutButton } from "@/frontend/components/auth/SignOutButton";

interface PortalShellProps {
  isSignedIn: boolean;
  role: UserRole | null;
  nav: { href: string; label: string }[];
  lang: Lang;
  children: ReactNode;
}

/**
 * Placement Portal shell. The active exam-taking route renders bare — no
 * portal nav, no "Admin Console" / "Review Workspace" links a student could
 * click away to mid-exam. Everywhere else keeps the normal role-aware chrome.
 */
export function PortalShell({ isSignedIn, role, nav, lang, children }: PortalShellProps) {
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const pathname = usePathname();
  const isSecureExam = pathname?.startsWith("/placement-portal/exam/") ?? false;

  if (isSecureExam) {
    return (
      <LangProvider value={lang}>
        <div lang={lang} className="min-h-screen bg-surface-grey">{children}</div>
      </LangProvider>
    );
  }

  return (
    <LangProvider value={lang}>
    <div lang={lang} className="min-h-screen bg-surface-grey">
      <header className="border-b border-surface-border bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4">
          <div>
            <Link href="/placement-portal" className="font-display text-lg font-extrabold text-navy">
              {t("Placement Portal Agent", "ప్లేస్‌మెంట్ పోర్టల్ ఏజెంట్", "प्लेसमेंट पोर्टल एजेंट")}
            </Link>
            <p className="text-xs text-ink-muted">
              {t("AI-predicted exam practice · BVCITS Training & Placement Cell", "AI అంచనా పరీక్షల సాధన · BVCITS శిక్షణ & ప్లేస్‌మెంట్ సెల్", "AI-अनुमानित परीक्षा अभ्यास · BVCITS प्रशिक्षण और प्लेसमेंट सेल")}
              {isSignedIn && role && (
                <>
                  {" · "}
                  <span className="font-semibold text-crimson">{userRoleName(role, lang)}</span>
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <LanguagePicker lang={lang} />
            {!isSignedIn && (
              <>
                <Link href="/login?next=/placement-portal/exams" className="text-sm font-medium text-ink-muted hover:text-crimson">
                  {t("Sign in", "సైన్ ఇన్", "साइन इन")}
                </Link>
                <Link
                  href="/signup?next=/placement-portal/exams"
                  className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy-700"
                >
                  {t("Create account", "ఖాతా సృష్టించండి", "खाता बनाएँ")}
                </Link>
              </>
            )}
            {isSignedIn && (
              <>
                <Link href="/dashboard" className="text-sm font-medium text-ink-muted hover:text-crimson">
                  {t("Dashboard", "డాష్‌బోర్డ్", "डैशबोर्ड")}
                </Link>
                <SignOutButton />
              </>
            )}
          </div>
        </div>

        {nav.length > 0 && (
          <nav aria-label={t("Placement portal", "ప్లేస్‌మెంట్ పోర్టల్", "प्लेसमेंट पोर्टल")} className="mx-auto max-w-6xl px-4">
            <ul className="flex flex-wrap gap-1 pb-2">
              {nav.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={pathname === item.href ? "page" : undefined}
                    className="inline-block rounded-md px-3 py-1.5 text-sm font-medium text-ink-muted transition hover:bg-surface-grey hover:text-crimson"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </header>

      <div className="mx-auto max-w-6xl px-4 py-8">{children}</div>
    </div>
    </LangProvider>
  );
}
