import type { Stage, Delivery } from "@/backend/bridge/circulars";
import { tri, type Lang } from "@/shared/bridge/shared";

export const root = "/dashboard/circulars";
export const historyLink = (id: string) => root + "/history?id=" + encodeURIComponent(id);

export function StageLabel({ stage, lang }: { stage: Stage; lang: Lang }) {
  const names = {
    pending: tri(lang, "Awaiting HOD review", "విభాగాధిపతి సమీక్ష కోసం", "विभागाध्यक्ष की समीक्षा बाकी"),
    approved: tri(lang, "HOD approved · Awaiting admin publication", "ఆమోదించారు · నిర్వాహకుల ప్రచురణ కోసం", "विभागाध्यक्ष की मंज़ूरी मिली · प्रशासक का प्रकाशन बाकी"),
    rejected: tri(lang, "Returned to staff", "సిబ్బందికి తిరిగి పంపారు", "कर्मचारी को लौटाया"),
    scheduled: tri(lang, "Scheduled", "సమయం నిర్ణయించారు", "समय तय है"),
    published: tri(lang, "Published", "ప్రచురితమైంది", "प्रकाशित"),
  };
  const tone = stage === "rejected" ? "bg-red-50 text-red-800"
    : stage === "pending" ? "bg-amber-50 text-amber-900"
    : stage === "published" ? "bg-emerald-50 text-emerald-800" : "bg-blue-50 text-blue-800";
  return <span className={`rounded-full px-3 py-1 text-xs font-semibold ${tone}`}>{names[stage]}</span>;
}

export function TelegramStatus({ status, lang }: { status?: Delivery; lang: Lang }) {
  if (!status) return null;
  const labels = {
    sent: tri(lang, "Sent to Telegram", "టెలిగ్రామ్‌కు పంపారు", "टेलीग्राम पर भेजा गया"),
    queued: tri(lang, "Telegram queued", "టెలిగ్రామ్ క్యూలో ఉంది", "टेलीग्राम की कतार में"),
    pending: tri(lang, "Telegram delivery pending", "టెలిగ్రామ్‌ పంపిణీ పెండింగ్‌లో ఉంది", "टेलीग्राम वितरण लंबित"),
    sandbox: tri(lang, "Sandbox only · No Telegram post", "పరీక్ష మాత్రమే · టెలిగ్రామ్‌కు పంపలేదు", "केवल परीक्षण · टेलीग्राम पर नहीं भेजा"),
  };
  return <span className="text-xs font-semibold text-ink-soft">{labels[status]}</span>;
}
