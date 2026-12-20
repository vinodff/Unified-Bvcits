"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import SiteHeader from "./SiteHeader";
import SiteFooter from "./SiteFooter";
import BvcitsAssistantLauncher from "@/frontend/components/chat/BvcitsAssistantLauncher";
import { ScrollProgress } from "@/frontend/components/motion/Primitives";

/**
 * The active exam-taking route runs as a locked-down, distraction-free
 * environment: no site nav (a student could click away mid-exam), no chat
 * widget, no scroll-progress bar layered above the exam's own header.
 * The portal and sign-in page have their own navigation and language controls.
 */
export default function AppChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isSecureExam = pathname?.startsWith("/placement-portal/exam/") ?? false;
  const isInterviewRoom = pathname?.startsWith("/placement-portal/interview/") ?? false;

  if (pathname.startsWith("/campusbridge")) return <>{children}</>;
  if (pathname === "/agents" || pathname === "/campus-map") return <main id="main">{children}</main>;

  if (isSecureExam || isInterviewRoom || pathname === "/admin/marketing-studio" || pathname === "/dashboard" || pathname?.startsWith("/dashboard/") || pathname === "/login" || pathname === "/signup" || pathname === "/auth/placement-invite") {
    return <main id="main">{children}</main>;
  }

  return (
    <>
      <ScrollProgress />
      <SiteHeader />
      <main id="main">{children}</main>
      <BvcitsAssistantLauncher />
      <SiteFooter />
    </>
  );
}
