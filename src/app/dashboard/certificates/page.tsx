import type { Metadata } from "next";
import { getSessionUser } from "@/backend/auth/server";
import { can } from "@/shared/auth/roles";
import { EmptyState } from "@/frontend/components/dashboard/ui";
import { Award } from "@/frontend/components/ui/icons";
import { CertificateGenerator } from "./certificate-generator";
import { BatchHistory } from "./batch-history";
import { listBatches } from "./actions";
import { pageLanguage } from "@/backend/i18n/page";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Certificate Generator | BVCITS",
  robots: { index: false, follow: false },
};

export default async function CertificatesPage() {
  const user = await getSessionUser();
  if (!user) return null;
  const { lang, t } = await pageLanguage();

  if (!can(user.role, "certificates.generate")) {
    return (
      <EmptyState
        icon={<Award className="h-8 w-8" />}
        text={t("The certificate generator is available for admin, management, and faculty accounts.", "సర్టిఫికెట్ జనరేటర్ అడ్మిన్, మేనేజ్‌మెంట్, ఫ్యాకల్టీ ఖాతాలకు మాత్రమే.", "प्रमाणपत्र जनरेटर एडमिन, प्रबंधन और फ़ैकल्टी खातों के लिए है।")}
      />
    );
  }

  const batches = await listBatches();

  return (
    <div lang={lang} className="space-y-8">
      <CertificateGenerator lang={lang} />
      {batches.length > 0 && <BatchHistory batches={batches} lang={lang} />}
    </div>
  );
}
