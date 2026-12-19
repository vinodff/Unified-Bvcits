import type { Metadata } from "next";
import BvcitsAssistantLauncher from "@/frontend/components/chat/BvcitsAssistantLauncher";
import CampusMap from "./campus-map";
import "./campus-map.css";
import { pageLanguage } from "@/backend/i18n/page";

export const metadata: Metadata = {
  title: "3D Campus Map",
  description: "Find campus buildings, choose a starting point and preview outdoor walking routes at BVCITS, Amalapuram.",
};

export default async function CampusMapPage() {
  const { lang, t } = await pageLanguage();
  return (
    <>
      <h1 lang={lang} className="sr-only">{t("BVCITS 3D Campus Map", "BVCITS 3D క్యాంపస్ మ్యాప్", "BVCITS 3D कैंपस नक्शा")}</h1>
      <CampusMap lang={lang} />
      <BvcitsAssistantLauncher eventOnly bubble={false} />
    </>
  );
}
