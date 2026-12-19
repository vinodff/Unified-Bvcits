import { redirect } from "next/navigation";
import { getSessionUser } from "@/backend/auth/server";
import { canAttemptExam } from "@/shared/placement/attempt-access";
import { StudentDashboard } from "@/frontend/components/placement/StudentDashboard";
import { pageLanguage } from "@/backend/i18n/page";

export const dynamic = "force-dynamic";

export default async function PlacementExamsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/placement-portal/exams");
  if (!canAttemptExam(user.role)) redirect("/dashboard?denied=1");
  const { t } = await pageLanguage();

  return (
    <div>
      <header className="mb-6">
        <h1 className="font-display text-2xl font-extrabold text-navy">{t("Exam Dashboard", "పరీక్షల డాష్‌బోర్డ్", "परीक्षा डैशबोर्ड")}</h1>
        <p className="mt-1 text-sm text-ink-muted">
          {t("Practise on faculty-approved predicted papers. Take them seriously — it’s a locked, proctored environment.",
            "అధ్యాపకులు ఆమోదించిన అంచనా ప్రశ్నపత్రాలతో సాధన చేయండి. జాగ్రత్తగా రాయండి — ఇది పర్యవేక్షణలో ఉండే లాక్ చేసిన వాతావరణం.",
            "शिक्षकों द्वारा स्वीकृत अनुमानित प्रश्नपत्रों से अभ्यास करें। गंभीरता से लें — यह निगरानी वाला बंद वातावरण है।")}
        </p>
      </header>
      <StudentDashboard />
    </div>
  );
}
