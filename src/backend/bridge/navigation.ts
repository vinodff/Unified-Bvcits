import type { UserRole } from "../../shared/auth/roles";
import { can } from "../../shared/auth/roles";
import { canAttemptExam } from "../../shared/placement/attempt-access";
import { bridgeCards } from "./cards";
import { legacyCards } from "./legacy";
import { tri, type BridgeRole, type Lang } from "../../shared/bridge/shared";

export type PortalLink = { href: string; label: string };
export type PortalItem = {
  key: "overview" | "circulars" | "notices" | "academics" | "careers" | "manage" | "map" | "profile";
  label: string;
} & ({ href: string } | { links: PortalLink[] });

/** Build from the same role-filtered cards as the dashboard. Only send visible links to the client. */
export function portalNavigation(role: UserRole, bridge: BridgeRole | null, lang: Lang): PortalItem[] {
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const cards = [...(bridge ? bridgeCards(bridge, lang) : []), ...legacyCards(role, lang)];
  const pick = (...paths: string[]): PortalLink[] => paths.flatMap(href => {
    const card = cards.find(item => item.href === href);
    return card ? [{ href, label: card.title }] : [];
  });
  const items: PortalItem[] = [];
  function add(key: PortalItem["key"], label: string, links: PortalLink[]) {
    if (links.length === 1) items.push({ key, ...links[0] });
    else if (links.length > 1) items.push({ key, label, links });
  }
  items.push({ key: "overview", href: "/dashboard", label: t("Overview", "అవలోకనం", "अवलोकन") });
  const circulars = "/dashboard/circulars";
  const notices = pick(circulars + "/create", circulars + "/request", circulars + "/review",
    circulars + "/schedule", circulars, circulars + "/history");
  const circularLabel = t("Circulars", "సర్క్యులర్లు", "परिपत्र");
  if (bridge === "student") items.push({ key: "circulars", href: circulars, label: circularLabel });
  else add("circulars", circularLabel, notices);

  items.push({ key: "notices", href: "/dashboard/announcements", label: t("Announcements", "ప్రకటనలు", "घोषणाएँ") });
  add("academics", t("Academics", "చదువులు", "शैक्षणिक"), role === "student" ? [
    { href: "/dashboard/attendance", label: t("Attendance", "హాజరు", "उपस्थिति") },
    { href: "/dashboard/timetable", label: t("Timetable", "సమయ పట్టిక", "समय सारणी") },
    { href: "/dashboard/results", label: t("Results", "ఫలితాలు", "परिणाम") },
    { href: "/dashboard/fees", label: t("Fees", "ఫీజులు", "शुल्क") },
  ] : pick("/dashboard/classes", "/dashboard/academics", "/admin/results", "/dashboard/certificates"));

  const careers: PortalLink[] = [
    { href: "/dashboard/opportunities", label: t("Opportunities", "అవకాశాలు", "अवसर") },
    ...pick("/dashboard/matches", "/dashboard/alerts", "/dashboard/opportunities/agent"),
  ];
  if (role === "student") careers.push({ href: "/dashboard/resume", label: t("Resume", "రెజ్యూమే", "रिज़्यूमे") });
  careers.push(...pick("/dashboard/feedback"));
  if (canAttemptExam(role)) careers.push({ href: "/placement-portal/exams", label: t("Placement prep", "ఉద్యోగ సన్నద్ధత", "प्लेसमेंट तैयारी") });
  if (can(role, "exams.create")) careers.push({ href: "/placement-portal/admin", label: t("Create exams", "పరీక్షలు సృష్టించండి", "परीक्षा बनाएँ") });
  if (can(role, "exams.review")) careers.push(
    { href: "/placement-portal/review", label: t("Review exams", "పరీక్షల సమీక్ష", "परीक्षा समीक्षा") },
    { href: "/placement-portal/analytics", label: t("Exam analytics", "పరీక్షల విశ్లేషణ", "परीक्षा विश्लेषण") },
  );
  add("careers", t("Careers", "కెరీర్", "करियर"), careers);
  add("manage", t("Manage", "నిర్వహణ", "प्रबंधन"), pick(
    "/dashboard/users", "/dashboard/access", "/dashboard/channels", "/dashboard/audit",
    "/dashboard/enquiries", "/dashboard/insights", "/admin/marketing-studio",
  ));
  items.push(
    { key: "map", href: "/campus-map", label: t("3D Campus Map", "3D మ్యాప్", "3D नक्शा") },
    { key: "profile", href: "/dashboard/profile", label: t("My profile", "నా ప్రొఫైల్", "मेरी प्रोफ़ाइल") },
  );
  return items;
}
