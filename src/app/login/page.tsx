import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import { getLoginDemo } from "@/lib/auth/demo";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { bridgeLang } from "@/lib/bridge/server";
import { tri } from "@/lib/bridge/shared";
import { LanguagePicker } from "@/components/bridge/Controls";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Sign In | BVCITS",
  description:
    "Sign in to your BVCITS account to access announcements, resources and services for students, parents, faculty and partners.",
};

/**
 * Only relative paths are accepted. An open redirect here would let a phishing
 * link sign a user in legitimately and then bounce them to an attacker's page,
 * which is far more convincing than a cold phishing form.
 *
 * `//evil.com` is rejected explicitly: it starts with "/" but browsers treat it
 * as protocol-relative and navigate off-site.
 */
function safeNext(value: string | string[] | undefined): string {
  if (
    typeof value !== "string" ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    /[\\\u0000-\u001f\u007f]/.test(value)
  ) {
    return "/dashboard";
  }
  return value;
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[]; demo?: string | string[] }>;
}) {
  // Read on the server and pass down as a plain prop. Using useSearchParams()
  // inside the form instead made Next client-render the entire subtree, so the
  // email and password inputs were absent from the SSR HTML until JS loaded.
  const { next, demo: role } = await searchParams;
  const lang = await bridgeLang();
  const t = (en:string,te:string,hi:string) => tri(lang,en,te,hi);
  const demo = getLoginDemo(role);
  const canSignIn = isSupabaseConfigured();

  return (
    <div lang={lang} className="min-h-screen bg-surface-subtle">
    <div className="flex justify-center pt-6"><LanguagePicker lang={lang}/></div>
    <AuthShell backLabel="BVCITS"
      wide={!!demo}
      title={t("Sign in","ప్రవేశించండి","साइन इन करें")}
      subtitle={canSignIn && demo?.selected
        ? t(`Your ${demo.selected.label} demo is ready. Select Sign in to continue.`,"డెమో సిద్ధంగా ఉంది. ప్రవేశించండి.","डेमो तैयार है। साइन इन करें।")
        : t("Students, parents, faculty and partners","విద్యార్థులు, తల్లిదండ్రులు, సిబ్బంది మరియు భాగస్వాములు","विद्यार्थी, माता-पिता, शिक्षक और भागीदार")}
      footer={
        <>
          {t("Don’t have an account?","ఖాతా లేదా?","खाता नहीं है?")}{" "}
          <Link href="/signup" className="font-semibold text-amber-900 hover:underline">
            {t("Create one","ఖాతా తెరవండి","खाता बनाएँ")}
          </Link>
        </>
      }
    >
      <LoginForm lang={lang} key={demo?.selected?.role} next={safeNext(next)} demo={demo} canSignIn={canSignIn} />
    </AuthShell>
    </div>
  );
}
