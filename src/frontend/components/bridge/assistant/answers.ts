import { LIVE_ROUTES, LOCAL_ROUTES } from "@/shared/campus-agent/catalog";
import type { AgentReply, ConversationContext, Lang, NavigationTarget } from "@/shared/campus-agent/types";
import { BVCITS_META } from "@/shared/data/bvcits-bot-knowledge";

export interface AssistantReply extends AgentReply {
  context: ConversationContext;
  detailEnglish?: string;
  detailTelugu?: string;
}

const campusLinks = new Set<string>([
  ...Object.values(LOCAL_ROUTES),
  ...Object.values(LIVE_ROUTES),
  BVCITS_META.admissionsHelplineHref,
]);

/** Only allow known campus pages, department routes and the published office number. */
export function isCampusLink(href: string): boolean {
  return campusLinks.has(href) || /^\/departments\/[a-z0-9-]+(?:\/[a-z0-9-]+)?$/.test(href);
}

export function readAnswer(reply: AssistantReply, language: Lang) {
  const te = language === "te";
  const links = new Map<string, string>();
  const office = () => {
    links.set(LOCAL_ROUTES.contact, te ? "కాలేజీ ఆఫీసు" : "College office");
    links.set(BVCITS_META.admissionsHelplineHref, BVCITS_META.admissionsHelpline);
  };

  // Booking requires an office confirmation. Never present an unconfirmed time as booked.
  if (reply.isFallback || reply.topic === "unknown" || reply.topic === "appointment") {
    const body = reply.topic === "appointment"
      ? (te ? "అపాయింట్‌మెంట్ సమయం ఖరారు చేయడానికి కాలేజీ ఆఫీసును సంప్రదించండి." : "Contact the college office to arrange a time for your visit.")
      : (te ? "ఈ వివరాలు కాలేజీ రికార్డుల్లో దొరకలేదు. కాలేజీ ఆఫీసును సంప్రదించండి." : "I couldn’t verify that in the campus records. The college office can help.");
    office();
    return { body, links, speech: body };
  }

  // If natural phrasing was generated, the API preserves the original grounded
  // answer in detail*. Use that version for both the display and the audio.
  const detail = te ? reply.detailTelugu : reply.detailEnglish;
  const raw = detail ?? (te ? reply.replyTelugu : reply.replyEnglish);
  const body = raw
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label: string, href: string) => {
      if (isCampusLink(href)) links.set(href, label);
      return "";
    })
    .replace(/[\p{Extended_Pictographic}\uFE0F]/gu, "")
    .replace(/^\s*Helpline\s*$/gm, "")
    .replace(/^\s*హెల్ప్‌లైన్\s*$/gm, "")
    .replace(/^[ ·]+/gm, "")
    .replace(/\n{2,}/g, "\n")
    .trim();

  // Results and timetables carry their source in a navigation card only.
  for (const card of reply.actionCards) {
    if (card.type !== "website_navigator" || !card.payload) continue;
    const target = card.payload as NavigationTarget;
    if (isCampusLink(target.href)) links.set(target.href, te ? target.titleTe : target.titleEn);
    for (const { href, label } of target.secondaryLinks ?? []) {
      if (isCampusLink(href)) links.set(href, label);
    }
  }
  if (reply.topic === "hostel" || reply.topic === "transport") office();
  const narration = detail ? body.replace(/\*\*/g, "") : te ? reply.spokenTelugu : reply.spokenEnglish;
  // The shared speech hook expands these two symbols in Telugu by default.
  const speech = te ? narration : narration.replace(/₹/g, "rupees ").replace(/LPA/g, "lakh per annum");
  return { body, links, speech };
}
