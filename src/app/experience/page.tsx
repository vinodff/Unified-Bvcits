import type { Metadata } from "next";

import HeroCore from "@/frontend/components/scroll3d/HeroCore";
import BentoHighlights from "@/frontend/components/scroll3d/BentoHighlights";
import TunnelDepartments from "@/frontend/components/scroll3d/TunnelDepartments";
import FaqAccordion from "@/frontend/components/scroll3d/FaqAccordion";
import ClosingCta from "@/frontend/components/scroll3d/ClosingCta";

export const metadata: Metadata = {
  title: "The BVCITS Experience",
  description:
    "A scroll-driven tour of BVC Institute of Technology & Science, Amalapuram — 40-acre campus, ten departments and 1,256+ placements in 2026.",
};

export default function ExperiencePage() {
  return (
    <>
      <HeroCore />
      <BentoHighlights />
      <TunnelDepartments />
      <FaqAccordion />
      <ClosingCta />
    </>
  );
}
