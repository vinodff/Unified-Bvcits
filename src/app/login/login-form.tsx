"use client";

import { useRef, useState } from "react";
import { authLink } from "@/shared/auth/return-path";
import { AuthError, AuthField, authInputCls } from "@/frontend/components/auth/AuthShell";
import type { DemoAccount, LoginDemo } from "@/shared/auth/demo";
import { tri, type Lang } from "@/shared/bridge/shared";
import { DemoAccounts } from "./demo-accounts";

import { useHydrated } from "@/frontend/components/bridge/useHydrated";

/**
 * `next` arrives already validated from the server. Deliberately no
 * useSearchParams() here — that hook opts the whole subtree out of
 * prerendering, which left the login inputs missing from the SSR HTML.
 */
export function LoginForm({
  next, lang,
  demo,
  canSignIn,
}: {
  next: string;
  lang: Lang;
  demo: LoginDemo | null;
  canSignIn: boolean;
}) {
  const t = (en:string,te:string,hi:string) => tri(lang,en,te,hi);
  const ready = useHydrated();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  async function signIn(email: string, password: string) {
    if (!canSignIn || busy) return;
    // Even when typed by hand, demo credentials belong only to the local app.
    if (demo?.localLoginUrl) {
      const account = demo.accounts.find((item) => item.email === email.toLowerCase());
      if (account) {
        window.location.assign(new URL(authLink("/login", next, account.role), demo.localLoginUrl).href);
        return;
      }
    }
    setError(null);
    setBusy(true);

    try {
      // Keep the Supabase browser SDK off the initial navigation path.
      const { getBrowserClient } = await import("@/frontend/auth/browser");
      const { error: signInError } = await getBrowserClient().auth.signInWithPassword({
        email,
        password,
      });
      if (signInError) {
        setError(
          signInError.message === "Invalid login credentials"
            ? t("Incorrect email or password.","ఈమెయిల్ లేదా పాస్‌వర్డ్ తప్పు.","ईमेल या पासवर्ड गलत है।")
            : t("Unable to sign in. Try again.","మళ్ళీ ప్రయత్నించండి.","फिर प्रयास करें।")
        );
        setBusy(false);
        return;
      }
    } catch {
      setError(t("Could not connect to the sign-in service. Please try again.","కనెక్షన్ లేదు. మళ్ళీ ప్రయత్నించండి.","कनेक्शन नहीं है। फिर प्रयास करें।"));
      setBusy(false);
      return;
    }

    // A full navigation discards any prefetched anonymous or previous-role pages.
    window.location.replace(next);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await signIn(String(data.get("email") ?? "").trim(), String(data.get("password") ?? ""));
  }

  /** Fill the visible fields so the reviewer can see what is being submitted. */
  function handleDemoPick(account: DemoAccount) {
    const form = formRef.current;
    if (!form || !demo || busy) return;

    const email = form.elements.namedItem("email") as HTMLInputElement;
    email.value = account.email;
    (form.elements.namedItem("password") as HTMLInputElement).value = demo.password;

    if (canSignIn) void signIn(account.email, demo.password);
    else email.focus();
  }

  return (
    <div className={demo ? "grid items-center gap-6 lg:grid-cols-2 lg:gap-8" : undefined}>
      <form ref={formRef} data-ready={ready} method="post" onSubmit={handleSubmit} className="space-y-4">
        <AuthField label={t("Email","ఈమెయిల్","ईमेल")}>
          <input
            name="email"
            type="email"
            defaultValue={demo?.selected?.email}
            required
            autoComplete="email"
            disabled={busy}
            className={authInputCls}
            placeholder="you@bvcits.edu.in"
          />
        </AuthField>

        <AuthField label={t("Password","పాస్‌వర్డ్","पासवर्ड")}>
          <input
            name="password"
            type="password"
            defaultValue={demo?.selected ? demo.password : undefined}
            required
            autoComplete="current-password"
            disabled={busy}
            className={authInputCls}
            placeholder={t("Your password","మీ పాస్‌వర్డ్","आपका पासवर्ड")}
          />
        </AuthField>

        <AuthError message={error} />

        {!canSignIn && (
          <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {demo ? "You can preview the demo details. " : ""}
            Sign-in is unavailable because Supabase isn’t configured.
          </p>
        )}

        <button type="submit" disabled={!ready || busy || !canSignIn} className="btn-primary w-full disabled:opacity-60">
          {busy ? t("Signing in…","ప్రవేశిస్తున్నారు…","साइन इन हो रहा है…") : t("Sign in","ప్రవేశించండి","साइन इन करें")}
        </button>
      </form>

      {demo && (
        <DemoAccounts next={next} ready={ready} lang={lang} demo={demo} canSignIn={canSignIn} busy={busy} onPick={handleDemoPick} />
      )}
    </div>
  );
}
