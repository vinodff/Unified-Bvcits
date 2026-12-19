export const languages = ["en", "te", "hi"] as const;
export type Lang = typeof languages[number];
export type BridgeRole = "student" | "staff" | "hod" | "admin";
export type BridgeActor = {
  id: string;
  name: string;
  role: BridgeRole;
  department: string | null;
};
export const tri = (lang: Lang, en: string, te: string, hi: string) =>
  lang === "te" ? te : lang === "hi" ? hi : en;

export function locale(lang: Lang) {
  return lang + "-IN";
}

export class BridgeError extends Error {
  constructor(public readonly status: number, message: string, public readonly auditDetail?: string) {
    super(message);
  }
}

export function roleLabel(role: BridgeRole, lang: Lang) {
  return {
    student: tri(lang, "Student", "విద్యార్థి", "विद्यार्थी"),
    staff: tri(lang, "Staff", "సిబ్బంది", "कर्मचारी"),
    hod: tri(lang, "Head of Department", "విభాగాధిపతి", "विभागाध्यक्ष"),
    admin: tri(lang, "Administrator", "నిర్వాహకులు", "प्रशासक"),
  }[role];
}
