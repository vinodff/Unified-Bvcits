import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Sparkles } from "lucide-react";
import { createClient, getSessionUser } from "@/backend/auth/server";
import { pageLanguage } from "@/backend/i18n/page";
import { employerTarget } from "@/shared/opportunities/application";
import { applicationListing, applicationStatus, localDesktop } from "@/backend/opportunities/application-server";
import { makeApplicationNote } from "@/shared/opportunities/application-note";
import { sanitizeSections } from "@/shared/resume/types";
import { ApplicationForm } from "./application-form";

export default async function ApplyPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (user?.role !== "student") notFound();
  const { id } = await params;
  const { t, lang } = await pageLanguage();
  const client = await createClient();
  const listing = await applicationListing(client, id, user.id);
  const back = (
    <Link href="/dashboard/opportunities" className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-stone-700 hover:underline">
      <ArrowLeft size={16} aria-hidden /> {t("Opportunities", "అవకాశాలు", "अवसर")}
    </Link>
  );
  if (!listing) return <div>{back}<p role="status" className="mt-4 text-ink">
    {t("This listing is no longer available.", "ఈ ప్రకటన ఇప్పుడు అందుబాటులో లేదు.", "यह अवसर अब उपलब्ध नहीं है।")}
  </p></div>;

  const { opportunity, tracked, key } = listing;
  const { applyUrl, title, organization } = opportunity;
  const target = employerTarget(opportunity);
  const canAutomate = !!target && localDesktop((await headers()).get("host"));
  const resume = await client.from("resumes").select("sections").eq("student_id", user.id)
    .order("updated_at", { ascending: false }).limit(1).maybeSingle();
  const sections = sanitizeSections(resume.data?.sections);
  const contact = sections.contact;
  const name = contact.fullName || user.fullName || "";
  const fullName = /^demo\b/i.test(name) ? "" : name;
  const { note, method } = await makeApplicationNote({
    opportunity, sections, fullName,
    profile: { department: user.department, preferences: user.opportunityPreferences, studyYear: user.studyYear },
  });
  const initialStatus = tracked ? "submitted" : applicationStatus(key);

  return (
    <div lang={lang} className="mx-auto max-w-3xl space-y-4 pb-24">
      {back}
      <div>
        <p className="mb-1 flex items-center gap-1.5 text-sm font-bold text-gold-800">
          <Sparkles aria-hidden size={17} />
          {canAutomate ? t("AI Auto Apply", "AI ఆటో అప్లై", "AI ऑटो अप्लाई")
            : t("AI application assistant", "AI దరఖాస్తు సహాయకుడు", "AI आवेदन सहायक")}
        </p>
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-stone-700">
          <strong>{organization}</strong>
          <Link href={applyUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline underline-offset-2">
            {new URL(applyUrl).hostname} <ArrowUpRight aria-hidden size={15} />
          </Link>
        </div>
      </div>
      {resume.error && <p role="status" className="text-sm text-maroon">
        {t("Some saved details were unavailable. Review the fields below.", "కొన్ని వివరాలు అందుబాటులో లేవు. దిగువ వివరాలు సరిచూడండి.", "कुछ जानकारी उपलब्ध नहीं है। नीचे विवरण जाँचें।")}
      </p>}
      <ApplicationForm key={JSON.stringify([key, title, organization, initialStatus])} reviewKey={key}
        id={id} title={title} organization={organization} url={applyUrl} initialTracked={tracked}
        formUrl={target?.formUrl ?? applyUrl} canAutomate={canAutomate} initialNote={note}
        initialStatus={initialStatus} method={method} lang={lang} />
    </div>
  );
}
