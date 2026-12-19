"use client";

import { useState } from "react";
import { getBrowserClient } from "@/frontend/auth/browser";
import { useHydrated } from "@/frontend/components/bridge/useHydrated";

export function SignOutButton({label = "Sign out", pending = "Signing out…", failed = "Sign-out failed. Try again."}: {label?:string;pending?:string;failed?:string}) {
  const ready = useHydrated();
  const [error,setError] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleSignOut() {
    setBusy(true);
    setError(false);
    // Both sessions must be closed independently, even if one service is down.
    const [portal, studio] = await Promise.allSettled([
      (async () => getBrowserClient().auth.signOut({ scope: "local" }))(),
      fetch("/api/marketing/auth/logout", {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(8000),
      }).then(async response => response.ok && (await response.json()).ok === true),
    ]);
    if (portal.status === "rejected" || portal.value.error) {
      setBusy(false);
      setError(true);
      return;
    }
    // replace() so the back button does not return to a dashboard page whose
    // cached HTML still shows the previous user's data.
    window.location.replace(studio.status === "fulfilled" && studio.value ? "/" : "/login?studioLogout=retry");
  }

  return (
    <>
    <button
      type="button"
      onClick={() => void handleSignOut()}
      disabled={!ready || busy}
      className="rounded-md border border-surface-border px-3 py-1.5 text-sm font-medium text-ink transition hover:border-crimson hover:text-crimson disabled:opacity-60"
    >
      {busy ? pending : label}
    </button>
    {error && <span role="alert" className="text-sm text-red-800">{failed}</span>}
    </>
  );
}
