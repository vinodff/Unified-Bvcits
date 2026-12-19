import { AccountSetup } from "@/frontend/components/auth/AccountSetup";
import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/frontend/components/auth/AuthShell";
import { getLoginDemo } from "@/shared/auth/demo";
import { isSupabaseConfigured } from "@/backend/supabase/client";
import { bridgeLang } from "@/backend/bridge/server";
import { tri } from "@/shared/bridge/shared";
import { LanguagePicker } from "@/frontend/components/bridge/Controls";
import { LoginForm } from "./login-form";
import { authLink, safeNext } from "@/shared/auth/return-path";

export const metadata: Metadata = {
  title: "Sign In | BVCITS",
  description:
    "Sign in to your BVCITS account to access announcements, resources and services for students, parents, faculty and partners.",
};


export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[]; demo?: string | string[]; studioLogout?: string }>;
}) {
  // Read on the server and pass down as a plain prop. Using useSearchParams()
  // inside the form instead made Next client-render the entire subtree, so the
  // email and password inputs were absent from the SSR HTML until JS loaded.
  const { next, demo: role, studioLogout } = await searchParams;
  const lang = await bridgeLang();
  const t = (en:string,te:string,hi:string) => tri(lang,en,te,hi);
  const demo = getLoginDemo(role);
  const canSignIn = isSupabaseConfigured();

  if (!isSupabaseConfigured()) return <AccountSetup />;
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
          <Link href={authLink("/signup", safeNext(next))} className="font-semibold text-amber-900 hover:underline">
            {t("Create one","ఖాతా తెరవండి","खाता बनाएँ")}
          </Link>
        </>
      }
    >
      {studioLogout === "retry" && <p role="alert" className="mb-4 text-sm text-maroon">
        {t("Portal sign-out succeeded. Studio sign-out could not be confirmed. Clear this site's cookies before sharing this device.",
          "పోర్టల్ నుండి నిష్క్రమించారు. స్టూడియో నిష్క్రమణ నిర్ధారణ కాలేదు. పరికరం పంచుకునే ముందు సైట్ కుకీలను తొలగించండి.",
          "पोर्टल से साइन आउट हो गया। स्टूडियो की पुष्टि नहीं हुई। डिवाइस साझा करने से पहले साइट की कुकी हटाएँ।")}
      </p>}
      <LoginForm lang={lang} key={demo?.selected?.role} next={safeNext(next)} demo={demo} canSignIn={canSignIn} />
    </AuthShell>
    </div>
  );
}
