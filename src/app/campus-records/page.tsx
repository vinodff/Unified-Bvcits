import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BUS_ROUTES, BVCITS_META as college, FEE_STRUCTURE } from "@/shared/data/bvcits-bot-knowledge";
import { sourceNames } from "@/shared/bridge/ask";
import type { Metadata } from "next";
import { bridgeLang } from "@/backend/bridge/server";
import { tri } from "@/shared/bridge/shared";
import { allDepartments, deptUrl } from "@/shared/campus-agent/catalog";
import { infrastructurePdf, officialCollegeSources } from "@/shared/bridge/public-sources";
import { campusDirectory } from "@/shared/data/campus-directory";

export const metadata: Metadata = { title: "College records | BVCITS" };

/** Public: the campus assistant and the Telegram bot cite these records, so anyone can open them. */
export default async function SourcesPage() {
  const lang = await bridgeLang();
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const sources = sourceNames(lang);
  const panel = "scroll-mt-36 space-y-3 rounded-2xl border border-surface-border bg-white p-5 shadow-card target:border-amber-600";
  const link = "inline-flex min-h-11 items-center gap-2 text-amber-900 underline underline-offset-4";
  return (
    <div lang={lang} className="mx-auto max-w-3xl space-y-5 px-4 py-10 text-ink">
      <Link href="/" className={link}><ArrowLeft aria-hidden size={18}/>{t("Home", "హోమ్", "होम")}</Link>
      <h1 className="text-2xl font-bold">{t("BVCITS college records", "BVCITS కళాశాల రికార్డులు", "BVCITS कॉलेज के दस्तावेज़")}</h1>
      <p>{t("These reference records are stored with the portal. Confirm current fees, routes and seat availability with the college.",
        "ఇవి పోర్టల్‌లోని వివరాలు. తాజా ఫీజులు, బస్సు మార్గాలు, సీట్ల లభ్యతను కళాశాలతో నిర్ధారించండి.",
        "ये रिकॉर्ड पोर्टल में सहेजे गए हैं। मौजूदा शुल्क, मार्ग और उपलब्ध सीटों की पुष्टि कॉलेज से करें।")}</p>
      <section id="directory" className={panel}>
        <h2 className="text-lg font-bold">{t("Campus directory and services", "క్యాంపస్ సంప్రదింపులు, సేవలు", "कैंपस संपर्क और सेवाएँ")}</h2>
        <div className="divide-y divide-surface-border">
          {Object.entries(campusDirectory).map(([id, record]) => <details key={id} id={id} className="scroll-mt-32 py-2">
            <summary className="cursor-pointer py-2 font-semibold">{record.title[lang]}</summary>
            <p className="mt-1 break-words">{record.answer[lang]}</p>
            <ul className="mt-2 flex flex-wrap gap-x-4 text-sm">
              {record.sources.map(source => <li key={source.url}>
                <a className={link} href={source.url}>{source.title}</a>
              </li>)}
            </ul>
          </details>)}
        </div>
      </section>
      <section id="college" className={panel}>
        <h2 className="text-lg font-bold">{sources.college}</h2>
        <p>{college.institutionName}</p>
        <p>{college.campusLocation}</p>
        <p>{college.accreditation}</p>
        <p>{t("Counselling code", "కౌన్సెలింగ్ కోడ్", "काउंसलिंग कोड")} · {college.counsellingCode}</p>
        <div className="flex flex-wrap gap-x-4">
          <a className={link} href={college.admissionsHelplineHref}>{college.admissionsHelpline}</a>
          <a className={link} href={"mailto:" + college.email}>{college.email}</a>
          <Link className={link} href="/contact-us">{t("Contact page", "సంప్రదింపులు", "संपर्क")}</Link>
          <a className={link} href={officialCollegeSources["/campus-records#college"]}>{t("Official college directory", "అధికారిక కళాశాల వివరాలు", "आधिकारिक कॉलेज निर्देशिका")}</a>
        </div>
      </section>
      <section id="fees" className={panel}>
        <h2 className="text-lg font-bold">{sources.fees}</h2>
        <dl className="divide-y">{FEE_STRUCTURE.map(f => <div key={f.program} className="space-y-1 py-3">
          <dt className="font-semibold">{f.program}</dt>
          <dd>{f.category} · {f.tuitionFeePerYear}</dd>
        </div>)}</dl>
        <a className={link} href={officialCollegeSources["/campus-records#fees"]}>{t("College admissions", "కళాశాల ప్రవేశాలు", "कॉलेज प्रवेश")}</a>
      </section>
      <section id="transport" className={panel}>
        <h2 className="text-lg font-bold">{sources.transport}</h2>
        <dl className="divide-y">{BUS_ROUTES.map(r => <div key={r.routeName} className="space-y-1 py-3">
          <dt className="font-semibold">{r.routeName} · {r.annualFee}</dt>
          <dd>{r.stops.join(" → ")}</dd>
        </div>)}</dl>
        <a className={link} href={infrastructurePdf + "#page=2"}>{t("Infrastructure report · page 2", "మౌలిక వసతుల నివేదిక · పేజీ 2", "बुनियादी ढाँचे की रिपोर्ट · पृष्ठ 2")}</a>
      </section>
      <section id="departments" className={panel}>
        <h2 className="text-lg font-bold">{sources.departments}</h2>
        <table className="w-full text-left text-sm">
          <thead><tr>
            <th>{t("Department", "విభాగం", "विभाग")}</th>
            <th>{t("Intake", "సీట్లు", "सीटें")}</th>
            <th>{t("Faculty", "అధ్యాపకులు", "शिक्षक")}</th>
          </tr></thead>
          <tbody className="divide-y">{allDepartments().map(({key,short,hod}) => <tr key={key}>
            <th scope="row"><Link className={link} href={deptUrl(hod.deptSlug)}>{short}</Link></th>
            <td>{hod.intake || "—"}</td><td>{hod.facultyCount}</td>
          </tr>)}</tbody>
        </table>
      </section>
      <section id="placements" className={panel}>
        <h2 className="text-lg font-bold">{sources.placements}</h2>
        <p>2026 · {college.totalPlacements2026}</p>
        <p>{t("Highest package", "అత్యధిక ప్యాకేజీ", "अधिकतम पैकेज")} · {college.highestPlacementPackage}</p>
        <p>{t("Average package", "సగటు ప్యాకేజీ", "औसत पैकेज")} · {college.averagePlacementPackage}</p>
        <p>{t("Recruiters", "నియామక సంస్థలు", "भर्ती करने वाली कंपनियाँ")} · {college.topRecruiters.join(", ")}</p>
        <Link className={link} href="/placements-cell">{t("Placement cell", "ప్లేస్‌మెంట్ విభాగం", "प्लेसमेंट विभाग")}</Link>
      </section>
    </div>
  );
}
