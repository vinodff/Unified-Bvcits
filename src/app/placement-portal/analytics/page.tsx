import { redirect } from "next/navigation";
import { getSessionUser } from "@/backend/auth/server";
import { can } from "@/shared/auth/roles";
import { AnalyticsDashboard } from "@/frontend/components/placement/AnalyticsDashboard";
import { pageLanguage } from "@/backend/i18n/page";

export const dynamic = "force-dynamic";

export default async function PlacementAnalyticsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/placement-portal/analytics");
  if (!can(user.role, "exams.review")) redirect("/placement-portal");
  const { t } = await pageLanguage();

  return (
    <div>
      <header className="mb-6">
        <h1 className="font-display text-2xl font-extrabold text-navy">{t("Exam Analytics", "పరీక్షల విశ్లేషణ", "परीक्षा विश्लेषण")}</h1>
        <p className="mt-1 text-sm text-ink-muted">
          {t("Score distribution, topic performance, time analysis and proctoring alerts across all attempts.", "అన్ని ప్రయత్నాల స్కోరు పంపిణీ, అంశాల ప్రదర్శన, సమయ విశ్లేషణ, పర్యవేక్షణ హెచ్చరికలు.", "सभी प्रयासों का अंक वितरण, विषयवार प्रदर्शन, समय विश्लेषण और निगरानी चेतावनियाँ।")}
        </p>
      </header>
      <AnalyticsDashboard />
    </div>
  );
}