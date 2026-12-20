import { Suspense } from "react";
import type { Metadata } from "next";
import StudioApp from "./studio-app";
import { isSupabaseConfigured } from "@/backend/supabase/client";

export const metadata: Metadata = {
  title: "Marketing Studio — BVCITS",
  description: "Create BVCITS event posts, review previews and approve social publishing.",
  robots: { index: false, follow: false },
};

export default function MarketingStudioPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-surface-subtle" />}>
      <StudioApp portalSignIn={isSupabaseConfigured()} />
    </Suspense>
  );
}
