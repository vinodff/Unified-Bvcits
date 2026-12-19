"use client";

import { useState } from "react";
import { getBrowserClient } from "@/frontend/auth/browser";
import { AuthError, AuthField, authInputCls } from "@/frontend/components/auth/AuthShell";
import { useHydrated } from "@/frontend/components/bridge/useHydrated";
import { tri, type Lang } from "@/shared/bridge/shared";

const MIN_PASSWORD_LENGTH = 8;

export function SignupForm({ next, configured, lang }: { next: string; configured: boolean; lang: Lang }) {
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const ready = useHydrated();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || busy || !configured) return;
    setError(null);

    const data = new FormData(event.currentTarget);
    const password = String(data.get("password") ?? "");

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(t(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`, `పాస్‌వర్డ్ కనీసం ${MIN_PASSWORD_LENGTH} అక్షరాలు ఉండాలి.`, `पासवर्ड में कम से कम ${MIN_PASSWORD_LENGTH} अक्षर हों।`));
      return;
    }
    if (password !== String(data.get("confirmPassword") ?? "")) {
      setError(t("Passwords do not match.", "పాస్‌వర్డ్‌లు సరిపోలడం లేదు.", "पासवर्ड मेल नहीं खाते।"));
      return;
    }

    setBusy(true);

    try {
      const { data: result, error: signUpError } = await getBrowserClient().auth.signUp({
        email: String(data.get("email") ?? "").trim(),
        password,
        options: {
          emailRedirectTo: window.location.origin + "/auth/confirm?" + new URLSearchParams({ next }),
          // Roles are assigned server-side.
          data: {
            full_name: String(data.get("fullName") ?? "").trim(),
            phone: String(data.get("phone") ?? "").trim(),
          },
        },
      });
      if (signUpError) setError(t("Registration could not be completed. Check your details and try again.",
        "నమోదు పూర్తి కాలేదు. మీ వివరాలను చూసి మళ్లీ ప్రయత్నించండి।", "पंजीकरण पूरा नहीं हुआ। अपनी जानकारी जाँचकर फिर प्रयास करें।"));
      else if (result.session) window.location.replace(next);
      else setDone(true);
    } catch {
      setError(t("Could not reach the registration service. Please try again.",
        "నమోదు సేవను చేరుకోలేకపోయాం. మళ్లీ ప్రయత్నించండి.", "पंजीकरण सेवा तक पहुँचा नहीं जा सका। फिर प्रयास करें।"));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-lg border border-green-100 bg-green-50 p-5 text-center">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-green-500 text-xl text-white">
          ✓
        </div>
        <h2 className="text-base font-bold text-green-800">{t("Account created", "ఖాతా సృష్టించబడింది", "खाता बन गया")}</h2>
        <p className="mt-1 text-sm text-green-700">
          {t("Check your email for a confirmation link, then sign in.", "నిర్ధారణ లింక్ కోసం మీ ఈమెయిల్ చూసి, తర్వాత సైన్ ఇన్ చేయండి।",
            "पुष्टि लिंक के लिए अपना ईमेल देखें, फिर साइन इन करें।")}
        </p>
      </div>
    );
  }

  return (
    <form method="post" onSubmit={handleSubmit} className="space-y-4">
      <AuthField label={t("Full name", "పూర్తి పేరు", "पूरा नाम")}>
        <input
          name="fullName"
          required
          minLength={2}
          maxLength={120}
          autoComplete="name"
          disabled={busy}
          className={authInputCls}
        />
      </AuthField>

      <AuthField label={t("Email", "ఈమెయిల్", "ईमेल")}>
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          disabled={busy}
          className={authInputCls}
        />
      </AuthField>

      <AuthField label={t("Mobile (optional)", "మొబైల్ (ఐచ్ఛికం)", "मोबाइल (वैकल्पिक)")}>
        <input
          name="phone"
          type="tel"
          inputMode="tel"
          pattern={"[0-9+][0-9 +\\(\\)\\-]{6,19}"}
          disabled={busy}
          className={authInputCls}
        />
      </AuthField>

      <AuthField label={t("Password", "పాస్‌వర్డ్", "पासवर्ड")}>
        <input
          name="password"
          type="password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          autoComplete="new-password"
          disabled={busy}
          className={authInputCls}
          placeholder={t(`At least ${MIN_PASSWORD_LENGTH} characters`, `కనీసం ${MIN_PASSWORD_LENGTH} అక్షరాలు`, `कम से कम ${MIN_PASSWORD_LENGTH} अक्षर`)}
        />
      </AuthField>

      <AuthField label={t("Confirm password", "పాస్‌వర్డ్ నిర్ధారించండి", "पासवर्ड की पुष्टि करें")}>
        <input
          name="confirmPassword"
          type="password"
          required
          autoComplete="new-password"
          disabled={busy}
          className={authInputCls}
        />
      </AuthField>

      <AuthError message={error} />

      {!configured && <p role="status">{t("Registration is currently unavailable.", "ప్రస్తుతం నమోదు అందుబాటులో లేదు.", "पंजीकरण अभी उपलब्ध नहीं है।")}</p>}
      <button type="submit" disabled={!ready || !configured || busy} className="btn-primary w-full disabled:opacity-60">
        {busy ? t("Creating account…", "ఖాతా సృష్టిస్తోంది…", "खाता बनाया जा रहा है…") : t("Create account", "ఖాతా సృష్టించండి", "खाता बनाएँ")}
      </button>

      <p className="text-xs text-ink-muted">
        {t("New accounts start with student access. An administrator assigns other roles.",
          "కొత్త ఖాతాలకు విద్యార్థి యాక్సెస్ ఉంటుంది. ఇతర పాత్రలను నిర్వాహకులు కేటాయిస్తారు.",
          "नए खातों को छात्र की पहुँच मिलती है। अन्य भूमिकाएँ प्रशासक तय करता है।")}
      </p>
    </form>
  );
}
