"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import SiteHeader from "./SiteHeader";
import SiteFooter from "./SiteFooter";
import BvcitsAssistantLauncher from "@/frontend/components/chat/BvcitsAssistantLauncher";
import SmoothScroll from "@/frontend/components/motion/SmoothScroll";

export default function CampusChrome({ children }: { children: ReactNode }) {
  const path = usePathname();
  const isPortal = ["/dashboard/", "/admin/", "/placement-portal", "/login", "/signup"].some(p => path.startsWith(p));
  return (
    <>
      {isPortal && <div className="flex justify-center bg-[#101c33] px-4 text-white">
        <Link href="/dashboard" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold">
          CampusBridge · Agent dashboard <ArrowUpRight size={16} />
        </Link>
      </div>}
      {!isPortal && <><SmoothScroll /><SiteHeader /></>}
      <main id="main">{children}</main>
      {!isPortal && <><SiteFooter /><BvcitsAssistantLauncher /></>}
    </>
  );
}
