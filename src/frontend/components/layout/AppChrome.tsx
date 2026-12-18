"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import dynamic from "next/dynamic";

const CampusChrome = dynamic(() => import("./CampusChrome"));

/* Campus navigation is deliberately scoped to the institutional pages. */
export default function AppChrome({ children }: { children: ReactNode }) {
  const path = usePathname();
  // CampusBridge (/campusbridge) renders its own phone-first shell with its own <main>.
  if (path.startsWith("/campusbridge")) return <>{children}</>;
  if (path === "/" || path === "/dashboard" || path.startsWith("/placement-portal/exam/")) {
    return <main id="main">{children}</main>;
  }
  return <CampusChrome>{children}</CampusChrome>;
}
