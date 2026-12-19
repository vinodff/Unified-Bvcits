import { redirect } from "next/navigation";
import { getSessionUser } from "@/backend/auth/server";
import { can } from "@/shared/auth/roles";
import { ReviewWorkspace } from "@/frontend/components/placement/ReviewWorkspace";
import { pageLanguage } from "@/backend/i18n/page";

export const dynamic = "force-dynamic";

export default async function PlacementReviewPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/placement-portal/review");
  if (!can(user.role, "exams.review")) redirect("/placement-portal");
  const { t } = await pageLanguage();

  return (
    <div>
      <header className="mb-6">
        <h1 className="font-display text-2xl font-extrabold text-navy">{t("Faculty Review Workspace", "అధ్యాపకుల సమీక్ష వర్క్‌స్పేస్", "शिक्षक समीक्षा वर्कस्पेस")}</h1>
        <p className="mt-1 text-sm text-ink-muted">
          {t("Inspect the research, edit the paper, then approve and publish it to students.", "పరిశోధన పరిశీలించి, ప్రశ్నపత్రం సవరించి, ఆమోదించి విద్యార్థులకు ప్రచురించండి.", "शोध देखें, प्रश्नपत्र संपादित करें, फिर स्वीकृत करके विद्यार्थियों के लिए प्रकाशित करें।")}
        </p>
      </header>
      <ReviewWorkspace />
    </div>
  );
}