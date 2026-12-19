"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getBrowserClient } from "@/lib/auth/browser";

export function SignOutButton({label = "Sign out", pending = "Signing out…", failed = "Sign-out failed. Try again."}: {label?:string;pending?:string;failed?:string}) {
  const router = useRouter();
  const [error,setError] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleSignOut() {
    setBusy(true);
    setError(false);
    try {
      const { error } = await getBrowserClient().auth.signOut({scope:"local"});
      if (error) throw error;
    } catch {
      setBusy(false);
      setError(true);
      return;
    }
    // replace() so the back button does not return to a dashboard page whose
    // cached HTML still shows the previous user's data.
    router.replace("/");
    router.refresh();
  }

  return (
    <>
    <button
      type="button"
      onClick={() => void handleSignOut()}
      disabled={busy}
      className="rounded-md border border-surface-border px-3 py-1.5 text-sm font-medium text-ink transition hover:border-crimson hover:text-crimson disabled:opacity-60"
    >
      {busy ? pending : label}
    </button>
    {error && <span role="alert" className="text-sm text-red-800">{failed}</span>}
    </>
  );
}
