import type { UserRole } from "@/shared/auth/roles";
import { tri, type Lang } from "@/shared/bridge/shared";

/** Portal role names in the selected language. Safe for client and server components. */
export function userRoleName(role: UserRole, lang: Lang): string {
  const names: Record<UserRole, [string, string, string]> = {
    student: ["Student", "విద్యార్థి", "विद्यार्थी"],
    parent: ["Parent / Guardian", "తల్లిదండ్రులు / సంరక్షకులు", "अभिभावक"],
    faculty: ["Faculty & Staff", "అధ్యాపకులు & సిబ్బంది", "शिक्षक व कर्मचारी"],
    management: ["Management", "యాజమాన్యం", "प्रबंधन"],
    regulatory: ["Regulatory Body", "నియంత్రణ సంస్థ", "नियामक संस्था"],
    recruiter: ["Recruiter", "నియామక సంస్థ", "भर्तीकर्ता"],
    trainer: ["Training Partner", "శిక్షణ భాగస్వామి", "प्रशिक्षण भागीदार"],
    admin: ["Administrator", "నిర్వాహకులు", "प्रशासक"],
  };
  const [en, te, hi] = names[role];
  return tri(lang, en, te, hi);
}
