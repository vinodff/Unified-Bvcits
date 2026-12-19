import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getSessionUser } from "@/backend/auth/server";
import { bridgeActor } from "@/backend/bridge/permissions";
import { bridgeLang } from "@/backend/bridge/server";
import { roleLabel, tri } from "@/shared/bridge/shared";
import { portalNavigation } from "@/backend/bridge/navigation";
import { userRoleName } from "@/backend/i18n/roles";
import { PortalHeader } from "@/frontend/components/dashboard/PortalHeader";
import { PortalTour } from "@/frontend/components/dashboard/PortalTour";
import BvcitsAssistantLauncher from "@/frontend/components/chat/BvcitsAssistantLauncher";
import "./portal.css";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  // Recheck the profile even with a valid token so deactivated users lose access.
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/dashboard");
  const lang = await bridgeLang();
  const actor = bridgeActor(user);

  return (
    <div lang={lang} className="campus-portal min-h-screen bg-surface-subtle">
      <PortalHeader key={user.id + (actor?.role ?? user.role)} lang={lang}
        name={user.fullName ?? user.email}
        roleLabel={actor ? roleLabel(actor.role, lang) : userRoleName(user.role, lang)}
        department={actor?.department ?? user.department}
        items={portalNavigation(user.role, actor?.role ?? null, lang)} />
      <div className="mx-auto max-w-6xl px-4 py-8">{children}</div>
      <PortalTour key={user.id} userId={user.id} lang={lang} />
      <div className="dashboard-assistant">
        <BvcitsAssistantLauncher bubble={false} label={tri(lang,"AI assistant","AI సహాయకుడు","AI सहायक")} />
      </div>
    </div>
  );
}
