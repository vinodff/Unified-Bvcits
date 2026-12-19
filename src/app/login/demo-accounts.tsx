"use client";

import { tri, roleLabel, type Lang } from "@/shared/bridge/shared";
import type { DemoAccount, LoginDemo } from "@/shared/auth/demo";
import { authLink } from "@/shared/auth/return-path";

export function DemoAccounts({
  next, ready, lang, demo, canSignIn, busy, onPick,
}: {
  next: string;
  lang: Lang;
  ready: boolean;
  demo: LoginDemo;
  canSignIn: boolean;
  busy: boolean;
  onPick: (account: DemoAccount) => void;
}) {
  const { accounts, password, localLoginUrl } = demo;
  const t = (en:string,te:string,hi:string) => tri(lang,en,te,hi);
  const instructions = canSignIn ? t("Choose a role to sign in.","ప్రవేశానికి పాత్ర ఎంచుకోండి.","साइन इन के लिए भूमिका चुनें।") : t("Choose a role to fill in the form.","వివరాలకు పాత్ర ఎంచుకోండి.","फ़ॉर्म भरने के लिए भूमिका चुनें।");
  const detailsByRole: Record<string, string[]> = {
    faculty: ["సర్క్యులర్లు పంపండి, ఆమోదం చూడండి","परिपत्र भेजें और स्वीकृति देखें"],
    hod: ["సవరించండి, ఆమోదించండి లేదా తిరిగి పంపండి","बदलें, स्वीकृत करें या लौटाएँ"],
    admin: ["ప్రచురణ, అనుమతులు, ఆడిట్","प्रकाशन, अनुमतियाँ और ऑडिट"],
    student: ["సర్క్యులర్లు, అవకాశాలు, రెజ్యూమే, గడువులు","परिपत्र, अवसर, रिज़्यूमे और अलर्ट"],
    parent: ["తల్లిదండ్రుల ప్రకటనలు","अभिभावकों की घोषणाएँ"],
  };
  const rowClass = "block w-full rounded-lg border border-surface-border px-3 py-2 text-left transition hover:border-crimson hover:bg-crimson-50 focus-visible:ring-2 focus-visible:ring-crimson disabled:opacity-60";

  return (
    <section className="min-w-0 border-t border-surface-border pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-navy">{t("Demo accounts","డెమో ఖాతాలు","डेमो खाते")}</h2>
        <span className="text-xs text-ink-soft">
          {t("Password","పాస్‌వర్డ్","पासवर्ड")} <code className="select-all rounded bg-amber-50 px-1.5 py-1 text-sm text-navy">{password}</code>
        </span>
      </div>

      <p role="status" className="mb-3 text-sm text-ink-soft">
        {localLoginUrl
          ? t("Choose a role to open the local demo.","స్థానిక డెమో కోసం పాత్ర ఎంచుకోండి.","स्थानीय डेमो के लिए भूमिका चुनें।")
          : busy ? t("Signing in…","ప్రవేశిస్తున్నారు…","साइन इन हो रहा है…") : instructions}
      </p>

      <ul className="space-y-2">
        {accounts.map((account) => {
          const details = (
            <>
              <span className="flex flex-wrap items-baseline justify-between gap-x-2">
                <span className="text-sm font-semibold text-navy">{lang === "en" ? account.label : account.role === "faculty" ? roleLabel("staff",lang) :
                  account.role === "hod" || account.role === "admin" || account.role === "student" ? roleLabel(account.role,lang) : t("Parent","తల్లిదండ్రులు","अभिभावक")}</span>
                <span className="break-all text-xs text-ink-soft">{account.email}</span>
              </span>
              <span className="mt-0.5 block text-xs text-ink-soft">{lang === "en" ? account.unlocks : detailsByRole[account.role]?.[lang === "te" ? 0 : 1]}</span>
            </>
          );
          return (
            <li key={account.email}>
              {localLoginUrl ? (
                <a href={new URL(authLink("/login", next, account.role), localLoginUrl).href} className={rowClass} referrerPolicy="no-referrer">
                  {details}
                </a>
              ) : (
                <button type="button" disabled={busy || !ready} onClick={() => onPick(account)} className={rowClass}>
                  {details}
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {localLoginUrl ? (
        <p className="mt-3 text-xs text-ink-soft">{t("Sign out of the demo before switching roles.","పాత్ర మార్చడానికి ముందు నిష్క్రమించండి.","भूमिका बदलने से पहले साइन आउट करें।")}</p>
      ) : canSignIn && (
        <p className="mt-3 text-xs text-amber-800">{t("Demo accounts have real permissions. Use sample data only.","నమూనా డేటా మాత్రమే వాడండి.","केवल नमूना डेटा का उपयोग करें।")}</p>
      )}
    </section>
  );
}
