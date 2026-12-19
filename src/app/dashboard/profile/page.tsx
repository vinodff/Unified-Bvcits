import type { Metadata } from "next";
import { getSessionUser, createClient } from "@/backend/auth/server";
import { ROLE_LABELS } from "@/shared/auth/roles";
import { bridgeLang } from "@/backend/bridge/server";
import { bridgeActor } from "@/backend/bridge/permissions";
import { roleLabel, tri } from "@/shared/bridge/shared";
import { kindLabel } from "@/backend/bridge/matches";
import { OPPORTUNITY_KINDS } from "@/shared/opportunities/types";
import { ProfileForm } from "./profile-form";
import { PreferenceForm } from "./preference-form";
import { EmailAlertsForm } from "./email-alerts-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: tri(await bridgeLang(), "My Profile", "నా ప్రొఫైల్", "मेरी प्रोफ़ाइल") + " | BVCITS",
    robots: { index: false, follow: false },
  };
}

export default async function ProfilePage() {
  const [user, lang] = await Promise.all([getSessionUser(), bridgeLang()]);
  if (!user) return null;
  const actor = bridgeActor(user);
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const otherRoles = {
    parent: t("Parent / Guardian", "తల్లిదండ్రులు / సంరక్షకులు", "माता-पिता / अभिभावक"),
    management: t("Management", "యాజమాన్యం", "प्रबंधन"),
    regulatory: t("Regulatory Body", "నియంత్రణ సంస్థ", "नियामक संस्था"),
    recruiter: t("Recruiter", "నియామక సంస్థ", "भर्ती करने वाला"),
    trainer: t("Training Partner", "శిక్షణ భాగస్వామి", "प्रशिक्षण भागीदार"),
  };
  const role = actor ? roleLabel(actor.role, lang) : { ...ROLE_LABELS, ...otherRoles }[user.role];

  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("full_name, phone, department, roll_number, employee_id, study_year, section, organization")
    .eq("id", user.id)
    .maybeSingle();

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy">{t("My profile", "నా ప్రొఫైల్", "मेरी प्रोफ़ाइल")}</h1>
        <p className="mt-1 text-sm text-ink-muted">
          {t("Signed in as", "లాగిన్ చేసిన ఖాతా", "साइन इन किया गया खाता")} {user.email} · <strong>{role}</strong>
        </p>
        {user.role === "student" && (
          <a href="#preferences" className="mt-2 inline-block text-sm font-semibold underline underline-offset-4">
            {t("Edit skills, interests and opportunity preferences", "నైపుణ్యాలు, ఆసక్తులు, అవకాశాల ప్రాధాన్యతలను మార్చండి", "कौशल, रुचियाँ और अवसरों की प्राथमिकताएँ बदलें")} ↓
          </a>
        )}
      </div>

      <ProfileForm
        lang={lang}
        role={user.role}
        initial={{
          fullName: data?.full_name ?? "",
          phone: data?.phone ?? "",
          department: data?.department ?? "",
          rollNumber: data?.roll_number ?? "",
          employeeId: data?.employee_id ?? "",
          studyYear: data?.study_year ?? null,
          section: data?.section ?? "",
          organization: data?.organization ?? "",
        }}
      />

      <EmailAlertsForm lang={lang} initial={user.emailAlerts} email={user.email} student={user.role === "student"} />

      {user.opportunityPreferences && (
        <PreferenceForm key={user.id} lang={lang} initial={user.opportunityPreferences}
          kinds={OPPORTUNITY_KINDS.map(value => ({ value, label: kindLabel(value, lang) }))} />
      )}

      <p className="rounded-lg border border-surface-border bg-white p-4 text-xs text-ink-muted">
        {user.role === "student" || user.role === "faculty" ? t("An administrator sets your role and verifies your department for circulars. Contact the institute to correct either one.",
          "నిర్వాహకులు మీ పాత్రను కేటాయించి, సర్క్యులర్ల కోసం మీ విభాగాన్ని ధృవీకరిస్తారు. మార్పుల కోసం కళాశాలను సంప్రదించండి.",
          "प्रशासक आपकी भूमिका तय करते हैं और परिपत्रों के लिए आपके विभाग की पुष्टि करते हैं। सुधार के लिए संस्थान से संपर्क करें।")
          : t("An administrator sets your role. Contact the institute to correct it.",
            "నిర్వాహకులు మీ పాత్రను కేటాయిస్తారు. మార్పు కోసం కళాశాలను సంప్రదించండి.",
            "प्रशासक आपकी भूमिका तय करते हैं। सुधार के लिए संस्थान से संपर्क करें।")}
      </p>
    </div>
  );
}
