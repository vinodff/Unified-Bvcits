import { redirect } from "next/navigation";
import { getSessionUser } from "@/backend/auth/server";
import { can } from "@/shared/auth/roles";
import { AdminConsole } from "@/frontend/components/placement/AdminConsole";
import { pageLanguage } from "@/backend/i18n/page";

export const dynamic = "force-dynamic";

export default async function PlacementAdminPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/placement-portal/admin");
  if (!can(user.role, "exams.create")) redirect("/placement-portal");
  const { t } = await pageLanguage();

  return (
    <div>
      <header className="mb-6">
        <h1 className="font-display text-2xl font-extrabold text-navy">{t("Admin Console", "అడ్మిన్ కన్సోల్", "एडमिन कंसोल")}</h1>
        <p className="mt-1 text-sm text-ink-muted">
          {t("Create exam requests, run the AI pipeline and watch each stage complete.", "పరీక్ష అభ్యర్థనలు సృష్టించి, AI పైప్‌లైన్ నడిపి, ప్రతి దశ పూర్తవడం చూడండి.", "परीक्षा अनुरोध बनाएँ, AI पाइपलाइन चलाएँ और हर चरण पूरा होते देखें।")}
        </p>
      </header>
      <AdminConsole />
    </div>
  );
}