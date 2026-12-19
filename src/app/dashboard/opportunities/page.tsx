import type { Metadata } from "next";
import Link from "next/link";
import { createClient, getSessionUser } from "@/backend/auth/server";
import { can } from "@/shared/auth/roles";
import {
  OPPORTUNITY_COLUMNS,
  OPPORTUNITY_KINDS,
  canonicalizeUrl,
  fromRow,
  isOpportunityKind,
  rankOpportunities,
} from "@/backend/opportunities";
import { FIT_WEIGHTS, studentSkillSet } from "@/backend/opportunities/fit";
import { istDate } from "@/backend/opportunities/runs";
import { isTrackerStatus, type TrackerStatus } from "@/shared/opportunities/tracker";
import { resumeSkillSet } from "@/shared/resume/gap";
import { sanitizeSections } from "@/shared/resume/types";
import { headers } from "next/headers";
import { attemptedUrls, localDesktop } from "@/backend/opportunities/application-server";
import { ChevronDown, ListFilter, SlidersHorizontal } from "lucide-react";
import { OpportunityCard } from "./opportunity-card";
import { kindLabel } from "@/backend/bridge/matches";
import { pageLanguage, type Translate } from "@/backend/i18n/page";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Opportunities | BVCITS",
  robots: { index: false, follow: false },
};

/** Postgres reports an absent table this way; 0006 has not been applied yet. */
const TABLE_MISSING = "PGRST205";

const dateFormat = (loc: string): Intl.DateTimeFormat => new Intl.DateTimeFormat(loc, {
  timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
});

function FitExplanation({ t }: { t: Translate }) {
  const w = FIT_WEIGHTS;
  return (
    <details className="mt-1 text-sm text-ink-soft">
      <summary className="w-fit cursor-pointer py-1 font-medium text-ink">{t("How fit is calculated", "సరిపోలిక ఎలా లెక్కిస్తారు", "मेल की गणना कैसे होती है")}</summary>
      <p className="mt-2 max-w-3xl">
        {t(`Fit estimates how closely a listing matches your profile and latest saved résumé. We count the share of listed skills you have (${w.skills} points), up to three department topics (${w.department}), interests (${w.interests}), role (${w.role}), opportunity type (${w.type}), location (${w.location}), work mode (${w.mode}) and study year (${w.year}).`,
          `ఒక ప్రకటన మీ ప్రొఫైల్, తాజా రెజ్యూమేకు ఎంత సరిపోతుందో అంచనా వేస్తుంది. మీకు ఉన్న నైపుణ్యాల శాతం (${w.skills} పాయింట్లు), మూడు వరకు విభాగ అంశాలు (${w.department}), ఆసక్తులు (${w.interests}), పాత్ర (${w.role}), అవకాశ రకం (${w.type}), ప్రాంతం (${w.location}), పని విధానం (${w.mode}), చదువు సంవత్సరం (${w.year}) లెక్కిస్తాం.`,
          `यह अनुमान लगाता है कि कोई सूची आपकी प्रोफ़ाइल और नवीनतम रिज़्यूमे से कितनी मेल खाती है। आपके पास मौजूद कौशल (${w.skills} अंक), तीन तक विभाग विषय (${w.department}), रुचियाँ (${w.interests}), भूमिका (${w.role}), अवसर प्रकार (${w.type}), स्थान (${w.location}), कार्य प्रकार (${w.mode}) और अध्ययन वर्ष (${w.year}) गिने जाते हैं।`)}
      </p>
      <p className="mt-1 max-w-3xl">
        {t("We skip missing details and convert the remaining points to a percentage. For equal scores, we use deadlines, source quality, opportunity type and freshness. Check eligibility with the organiser.",
          "లేని వివరాలను వదిలేసి మిగిలిన పాయింట్లను శాతంగా మారుస్తాం. సమాన స్కోర్లకు గడువు, మూలం నాణ్యత, అవకాశ రకం, తాజాదనం చూస్తాం. అర్హతను నిర్వాహకులతో నిర్ధారించుకోండి.",
          "अनुपलब्ध जानकारी छोड़कर बाकी अंकों को प्रतिशत में बदला जाता है। बराबर अंकों पर अंतिम तिथि, स्रोत की गुणवत्ता, अवसर प्रकार और नयापन देखा जाता है। पात्रता की पुष्टि आयोजक से करें।")}
      </p>
    </details>
  );
}

export default async function OpportunitiesPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) return null;
  const { lang, t, loc } = await pageLanguage();
  const checkedDate = dateFormat(loc);
  const local = localDesktop((await headers()).get("host"));

  const params = await searchParams;
  const activeKind = isOpportunityKind(params.kind) ? params.kind : null;

  const supabase = await createClient();
  const now = new Date();
  const today = istDate(now);
  const isStudent = user.role === "student";
  const canModerate = can(user.role, "opportunities.moderate");

  // Filter before the cap so a busy category cannot hide another's entries.
  let listings = supabase.from("opportunities").select(`${OPPORTUNITY_COLUMNS}, last_check_result`);
  if (activeKind) listings = listings.eq("kind", activeKind);
  if (!canModerate) {
    listings = listings
      .eq("status", "verified")
      .is("retired_at", null)
      .or(`deadline.is.null,deadline.gte.${today}`)
      .or("last_check_result.is.null,last_check_result.not.in.(gone,expired)");
  }
  // All queries use the signed-in user's cookie and RLS. Only the extracted
  // skills enter the local scorer. Discovery never receives student data.
  const [opportunityResult, savesResult, resumeResult] = await Promise.all([
    listings.order("discovered_at", { ascending: false }).limit(200),
    supabase.from("opportunity_saves").select("opportunity_id, status").eq("user_id", user.id),
    isStudent
      ? supabase.from("resumes").select("sections").eq("student_id", user.id)
          .order("updated_at", { ascending: false }).limit(1).maybeSingle()
      : null,
  ]);

  const setupNeeded = opportunityResult.error?.code === TABLE_MISSING;

  const savedByOpportunity = new Map<string, TrackerStatus>();
  for (const row of savesResult.data ?? []) {
    if (typeof row.opportunity_id === "string" && isTrackerStatus(row.status)) {
      savedByOpportunity.set(row.opportunity_id, row.status);
    }
  }

  const checks = new Map<string, unknown>();
  const records = (opportunityResult.data ?? []).flatMap((row) => {
    const opportunity = fromRow(row);
    if (!opportunity || !canonicalizeUrl(opportunity.applyUrl)) return [];
    if (!canModerate && opportunity.closesAt && Date.parse(opportunity.closesAt) <= now.getTime()) return [];
    checks.set(opportunity.id, row.last_check_result);
    return [opportunity];
  });
  const profile = {
    department: user.department,
    studyYear: user.studyYear,
    preferences: user.opportunityPreferences,
    resumeSkills: resumeSkillSet(sanitizeSections(resumeResult?.data?.sections)),
  };
  const skillCount = studentSkillSet(profile).size;
  const ranked = rankOpportunities(records, profile, now, isStudent ? "fit" : "priority");
  const attempts = isStudent ? attemptedUrls(user.id, records.map(row => row.applyUrl)) : null;

  const filters = [null, ...OPPORTUNITY_KINDS].map((kind) => (
    <Link
      key={kind ?? "all"}
      href={kind ? `/dashboard/opportunities?kind=${kind}` : "/dashboard/opportunities"}
      aria-current={activeKind === kind ? "page" : undefined}
      className={`inline-flex min-h-9 items-center rounded-full border px-3 py-1 text-xs font-semibold transition ${
        activeKind === kind
          ? "border-ink bg-ink text-white"
          : "border-surface-border bg-white text-ink-soft hover:border-gold hover:text-ink"
      }`}
    >
      {kind ? kindLabel(kind, lang) : t("All", "అన్నీ", "सभी")}
    </Link>
  ));

  return (
    <div lang={lang} className="space-y-4 pb-24 sm:space-y-5">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-ink">{t("Opportunities", "అవకాశాలు", "अवसर")}</h1>
            <p className="mt-1 text-sm text-ink-soft">
              {t("Daily web search", "రోజువారీ వెబ్ శోధన", "दैनिक वेब खोज")}
              {isStudent && " · " + t("Best fit first", "బాగా సరిపోయేవి ముందు", "सबसे उपयुक्त पहले")}
              {isStudent && user.department && <strong> · {user.department}</strong>}
              {isStudent && user.studyYear && ` · ${t("Year", "సంవత్సరం", "वर्ष")} ${user.studyYear}`}
              {skillCount > 0 && ` · ${t(`${skillCount} skill${skillCount === 1 ? "" : "s"}`, `${skillCount} నైపుణ్యాలు`, `${skillCount} कौशल`)}`}
            </p>
          </div>
          {isStudent && (
            <Link
              href="/dashboard/profile#preferences"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-surface-border bg-white px-3 py-2 text-sm font-semibold text-ink hover:border-gold"
            >
              <SlidersHorizontal aria-hidden size={16} />
              {skillCount ? t("Edit profile & preferences", "ప్రొఫైల్ & ఆసక్తులు మార్చండి", "प्रोफ़ाइल व पसंद बदलें") : t("Add skills & preferences", "నైపుణ్యాలు & ఆసక్తులు జోడించండి", "कौशल व पसंद जोड़ें")}
            </Link>
          )}
        </div>
        {isStudent && <FitExplanation t={t} />}
        {resumeResult?.error && (
          <p role="status" className="mt-2 text-sm text-amber-800">
            {t("Could not load your latest résumé. Fit uses your saved profile only.", "మీ తాజా రెజ్యూమే లోడ్ కాలేదు. సరిపోలిక మీ ప్రొఫైల్ ఆధారంగా మాత్రమే.", "आपका नवीनतम रिज़्यूमे लोड नहीं हुआ। मेल केवल प्रोफ़ाइल पर आधारित है।")}
          </p>
        )}
      </div>

      {setupNeeded && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          <p className="font-semibold">{t("Opportunities are unavailable.", "అవకాశాలు అందుబాటులో లేవు.", "अवसर उपलब्ध नहीं हैं।")}</p>
          <p className="mt-1">{canModerate
            ? t("Apply the opportunity database migrations before running discovery.", "శోధన ప్రారంభించే ముందు అవకాశాల డేటాబేస్ మైగ్రేషన్లు అమలు చేయండి.", "खोज चलाने से पहले अवसर डेटाबेस माइग्रेशन लागू करें।")
            : t("Contact your campus administrator for help.", "సహాయం కోసం కళాశాల నిర్వాహకులను సంప్రదించండి.", "सहायता के लिए कॉलेज प्रशासक से संपर्क करें।")}</p>
        </div>
      )}

      {opportunityResult.error && !setupNeeded && (
        <p role="alert" className="rounded-md border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">
          {t("Could not load opportunities. Please try again.", "అవకాశాలు లోడ్ కాలేదు. మళ్ళీ ప్రయత్నించండి.", "अवसर लोड नहीं हो सके। फिर प्रयास करें।")}
          {canModerate && ` ${opportunityResult.error.message}`}
        </p>
      )}

      <nav aria-label={t("Filter by type", "రకం ప్రకారం వడపోత", "प्रकार से छाँटें")}>
        <div className="hidden flex-wrap gap-2 md:flex">{filters}</div>
        <details key={activeKind ?? "all"} className="group md:hidden">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl border border-surface-border bg-white px-3 text-sm font-semibold text-ink [&::-webkit-details-marker]:hidden">
            <ListFilter size={17} aria-hidden />
            {activeKind ? kindLabel(activeKind, lang) : t("All types", "అన్ని రకాలు", "सभी प्रकार")}
            <ChevronDown className="ml-auto group-open:rotate-180" aria-hidden size={16} />
          </summary>
          <div className="mt-2 flex flex-wrap gap-2">{filters}</div>
        </details>
      </nav>

      {savesResult.error && (
        <p role="status" className="text-sm text-amber-800">{t("Could not load your saved applications. Reload to try again.", "మీరు సేవ్ చేసిన దరఖాస్తులు లోడ్ కాలేదు. పేజీని మళ్ళీ లోడ్ చేయండి.", "आपके सहेजे गए आवेदन लोड नहीं हुए। पेज फिर से लोड करें।")}</p>
      )}

      {!opportunityResult.error && ranked.length === 0 && (
        <p className="rounded-xl border border-dashed border-surface-border bg-white p-8 text-center text-sm text-ink-soft">
          {activeKind ? t("No open listings in this category right now.", "ఈ విభాగంలో ప్రస్తుతం అవకాశాలు లేవు.", "इस श्रेणी में अभी कोई अवसर नहीं है।")
            : t("No open listings right now.", "ప్రస్తుతం అవకాశాలు లేవు.", "अभी कोई अवसर नहीं है।")}{" "}
          {activeKind && (
            <Link href="/dashboard/opportunities" className="font-semibold text-ink underline underline-offset-4">
              {t("View all opportunities", "అన్ని అవకాశాలు చూడండి", "सभी अवसर देखें")}
            </Link>
          )}
        </p>
      )}
      {ranked.length > 0 && (
        <ul className="grid gap-4 min-[960px]:grid-cols-2 min-[960px]:gap-5 has-[details[open]]:items-start">
          {ranked.map(({ opportunity, score }) => (
            <OpportunityCard
              key={opportunity.id}
              opportunity={opportunity}
              fit={isStudent ? score.fit : null}
              department={user.department}
              savedStatus={savesResult.error ? undefined : savedByOpportunity.get(opportunity.id) ?? null}
              local={local}
              attempted={!!attempts?.has(opportunity.applyUrl)}
              canModerate={canModerate}
              check={checks.get(opportunity.id)}
              now={now}
              checkedDate={checkedDate}
              lang={lang}
              t={t}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
