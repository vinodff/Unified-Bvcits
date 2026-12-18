import type { Metadata } from "next";
import { cookies } from "next/headers";
import "@fontsource-variable/anek-telugu";
import "@fontsource-variable/anek-devanagari";
import type { ReactNode } from "react";
import { CampusBridgeProvider, type ClientUser } from "@/frontend/components/campusbridge/core";
import { Shell } from "@/frontend/components/campusbridge/ui";
import { sessionUserFromToken } from "@/backend/campusbridge/auth";
import { SESSION_COOKIE } from "@/backend/campusbridge/config";
import { getDb } from "@/backend/campusbridge/db";
import { isUiLang, LANG_COOKIE, type UiLang } from "@/shared/campusbridge/i18n";
import { permissionsFor } from "@/shared/campusbridge/roles";
import "./campusbridge.css";

// Anek is one family designed for Latin, Telugu and Devanagari together (Ek Type,
// an Indian foundry), so all three languages share one voice. Self-hosted via
// @fontsource like the rest of the site, so builds work offline.

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "CampusBridge",
  description: "BVCITS circulars with HOD approval, matched opportunities and a Telugu–English campus assistant.",
};

export default async function CampusBridgeLayout({ children }: { children: ReactNode }) {
  const jar = await cookies();
  const langCookie = jar.get(LANG_COOKIE)?.value;
  const lang: UiLang = isUiLang(langCookie) ? langCookie : "en";

  let user: ClientUser | null = null;
  try {
    const db = await getDb();
    const u = await sessionUserFromToken(db, jar.get(SESSION_COOKIE)?.value);
    if (u) user = { id: u.id, email: u.email, fullName: u.fullName, role: u.role, department: u.department, studyYear: u.studyYear };
  } catch {
    user = null;
  }

  return (
    <div>
      <CampusBridgeProvider initialLang={lang} initialUser={user} initialPermissions={user ? permissionsFor(user.role) : []}>
        <Shell>{children}</Shell>
      </CampusBridgeProvider>
    </div>
  );
}
