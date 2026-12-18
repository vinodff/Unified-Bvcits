import { redirect } from "next/navigation";
import Link from "next/link";
import type { ReactNode } from "react";
import { getSessionUser } from "@/backend/auth/server";
import { ROLE_LABELS } from "@/shared/auth/roles";
import { SignOutButton } from "@/frontend/components/auth/SignOutButton";

export const dynamic = "force-dynamic";

/**
 * The middleware already blocked anonymous requests, but this re-check is not
 * redundant: middleware only proves a valid token exists, while getSessionUser
 * also confirms the profile still exists and the account is still active. An
 * admin who deactivates someone must not have to wait for their token to lapse.
 */
export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/dashboard");

  return (
    <div className="min-h-screen bg-surface-subtle">
      <header className="border-b border-surface-border bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 text-sm">
          <span>{user.fullName ?? user.email} · {ROLE_LABELS[user.role]}</span>
          <nav aria-label="Account" className="flex flex-wrap items-center gap-4 font-medium">
            <Link href="/dashboard/services">Campus services</Link>
            <Link href="/dashboard/profile">My profile</Link>
            <SignOutButton />
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-8">{children}</div>
    </div>
  );
}
