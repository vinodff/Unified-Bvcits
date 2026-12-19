import Link from "next/link";
import { getServiceClient } from "@/backend/auth/server";
import { bridgeLang, requireBridgePage } from "@/backend/bridge/server";
import { tri } from "@/shared/bridge/shared";
import { AccessManager } from "./manager";

export const dynamic = "force-dynamic";

export default async function CampusAccess({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requireBridgePage(["admin"]);
  const lang = await bridgeLang();
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const requested = Number((await searchParams).page);
  const page = Number.isSafeInteger(requested) && requested > 0 && requested < 100000 ? requested : 1;
  const pageSize = 100;
  const start = (page - 1) * pageSize;
  const { data, error } = await getServiceClient().from("profiles")
    .select("id,full_name,role").eq("is_active", true).in("role", ["faculty", "student"])
    .order("full_name").order("id").range(start, start + pageSize);
  return (
    <div className="max-w-2xl space-y-5">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-navy">{t("Campus access", "క్యాంపస్ అనుమతులు", "कैंपस अनुमतियाँ")}</h1>
        <p className="text-sm text-ink-muted">
          {t("Assign a verified department. Staff can request circulars. HODs can review requests and create department circulars.",
            "విభాగం కేటాయించండి. సిబ్బంది సర్క్యులర్లు కోరవచ్చు. విభాగాధిపతులు వాటిని సమీక్షించవచ్చు, సర్క్యులర్లు రాయవచ్చు.",
            "विभाग तय करें। कर्मचारी परिपत्र का अनुरोध कर सकते हैं। विभागाध्यक्ष अनुरोध जाँच सकते हैं और परिपत्र बना सकते हैं।")}
        </p>
      </div>
      {error ? <p role="alert">{t("Could not load the directory.", "జాబితా అందుబాటులో లేదు.", "सूची उपलब्ध नहीं है।")}</p>
        : !data?.length ? <p>{t("No active accounts here.", "సక్రియ ఖాతాలు లేవు.", "कोई सक्रिय खाता नहीं है।")}</p>
        : <AccessManager key={page} users={data.slice(0, pageSize)} lang={lang} />}
      <nav className="flex flex-wrap gap-5 text-sm font-semibold underline underline-offset-4">
        {page > 1 && <Link href={"?page=" + (page - 1)}>{t("Previous accounts", "మునుపటి ఖాతాలు", "पिछले खाते")}</Link>}
        {data && data.length > pageSize && <Link href={"?page=" + (page + 1)}>{t("Next accounts", "తదుపరి ఖాతాలు", "अगले खाते")}</Link>}
        <Link href="/dashboard/users">{t("Manage users", "వినియోగదారులు", "उपयोगकर्ता प्रबंधन")}</Link>
        <Link href="/dashboard/audit">{t("Audit log", "ఆడిట్ చరిత్ర", "ऑडिट लॉग")}</Link>
      </nav>
    </div>
  );
}
