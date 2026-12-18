import type { Metadata } from "next";
import { Dashboard } from "@/frontend/components/bridge/Dashboard";
import { getSessionUser } from "@/backend/auth/server";
import { isSupabaseConfigured, isSupabaseAdminConfigured } from "@/backend/supabase/client";

export const metadata: Metadata = {
  title: { absolute: "Agent dashboard · CampusBridge" },
  icons: { icon: "/bridge/mark.svg" },
  robots: { index: false, follow: false },
};

// Keep the public, sample-based workspace separate from the session-gated
// layout and server actions under app/dashboard/*.
export default async function DashboardPage({searchParams}: {
  searchParams: Promise<{agent?: string; denied?: string; build?: string}>;
}) {
  const [user, params] = await Promise.all([getSessionUser(), searchParams]);
  return <Dashboard role={user?.role ?? null} authEnabled={isSupabaseConfigured()}
    serviceEnabled={isSupabaseAdminConfigured()} denied={params.denied === "1"} initialAgent={params.agent} build={params.build === "1"} />;
}
