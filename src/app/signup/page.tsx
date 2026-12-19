import { AccountSetup } from "@/frontend/components/auth/AccountSetup";
import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/frontend/components/auth/AuthShell";
import { SignupForm } from "./signup-form";
import { safeNext, authLink } from "@/shared/auth/return-path";
import { isSupabaseConfigured } from "@/backend/supabase/client";
import { LanguagePicker } from "@/frontend/components/bridge/Controls";
import { pageLanguage } from "@/backend/i18n/page";

export const metadata: Metadata = {
  title: "Create Account | BVCITS",
  description:
    "Create a BVCITS account to access announcements and services for students, parents, recruiters and training partners.",
};

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  if (!isSupabaseConfigured()) return <AccountSetup />;
  const next = safeNext((await searchParams).next);
  const { lang, t } = await pageLanguage();
  return (
    <AuthShell
      title={t("Create your account", "మీ ఖాతాను సృష్టించండి", "अपना खाता बनाएँ")}
      subtitle={t("Register for the BVCITS portal.", "BVCITS పోర్టల్ కోసం నమోదు చేసుకోండి.", "BVCITS पोर्टल के लिए पंजीकरण करें।")}
      footer={
        <>
          {t("Already registered?", "ఇప్పటికే నమోదు చేసుకున్నారా?", "पहले से पंजीकृत हैं?")}{" "}
          <Link href={authLink("/login", next)} className="font-semibold text-amber-900 hover:underline">
            {t("Sign in", "సైన్ ఇన్ చేయండి", "साइन इन करें")}
          </Link>
        </>
      }
    >
      <div lang={lang} className="space-y-4">
        <LanguagePicker lang={lang} />
        <SignupForm next={next} configured={isSupabaseConfigured()} lang={lang} />
      </div>
    </AuthShell>
  );
}
