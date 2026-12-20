"use client";

import { useState, type FormEvent } from "react";
import { getBrowserClient } from "@/frontend/auth/browser";
import { AuthError, AuthField, authInputCls } from "@/frontend/components/auth/AuthShell";
import { useHydrated } from "@/frontend/components/bridge/useHydrated";

const buttonClass = "w-full rounded-md bg-gold px-4 py-2.5 text-sm font-semibold text-black hover:bg-amber-400 disabled:opacity-60";

export function InviteForm({ next }: { next: string }) {
  const ready = useHydrated();
  const [busy, setBusy] = useState(false);
  const [activated, setActivated] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function accept() {
    const token = new URLSearchParams(window.location.hash.slice(1)).get("token");
    if (!token || !/^[a-zA-Z0-9_-]{32,128}$/.test(token)) {
      setError("Open the complete access link from your college email.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const { data } = await getBrowserClient().auth.verifyOtp({ token_hash: token, type: "invite" });
      if (!data.session) {
        setError("This invitation has expired or has already been used. Contact your placement team if you still need access.");
        return;
      }
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      setActivated(true);
    } catch {
      setError("Could not reach the sign-in service. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !activated) return;
    const fields = new FormData(event.currentTarget);
    const password = String(fields.get("password") ?? "");
    if (password.length < 8 || password !== fields.get("confirmation")) {
      setError("Use at least eight characters and enter the same password in both fields.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const result = await getBrowserClient().auth.updateUser({ password });
      if (result.error) {
        setError("That password could not be saved. Try a different password.");
        return;
      }
      window.location.replace(next);
    } catch {
      setError("Could not reach the sign-in service. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!activated) return (
    <div className="space-y-4">
      <AuthError message={error} />
      <button type="button" disabled={!ready || busy} onClick={accept} className={buttonClass}>
        {busy ? "Activating…" : "Activate my account"}
      </button>
    </div>
  );

  return (
    <form onSubmit={savePassword} className="space-y-4">
      <p className="text-sm text-stone-600">Choose a password so you can sign in again with your college email.</p>
      <AuthField label="New password">
        <input name="password" type="password" autoComplete="new-password" minLength={8} required className={authInputCls} />
      </AuthField>
      <AuthField label="Confirm password">
        <input name="confirmation" type="password" autoComplete="new-password" minLength={8} required className={authInputCls} />
      </AuthField>
      <AuthError message={error} />
      <button type="submit" disabled={busy} className={buttonClass}>
        {busy ? "Saving…" : "Save password and continue"}
      </button>
    </form>
  );
}
