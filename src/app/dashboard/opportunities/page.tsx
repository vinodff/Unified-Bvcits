import type { Metadata } from "next";
import Link from "next/link";
import { createClient, getSessionUser } from "@/lib/auth/server";
import { can } from "@/lib/auth/roles";
import {
  OPPORTUNITY_COLUMNS,
  OPPORTUNITY_KINDS,
  canonicalizeUrl,
  daysUntil,
  fromRow,
  isOpportunityKind,
  rankOpportunities,
} from "@/lib/opportunities";
import { FIT_WEIGHTS, studentSkillSet, type ProfileFit } from "@/lib/opportunities/fit";
import { istDate } from "@/lib/opportunities/runs";
import { isTrackerStatus, type TrackerStatus } from "@/lib/opportunities/tracker";
import { resumeSkillSet } from "@/lib/resume/gap";
import { sanitizeSections } from "@/lib/resume/types";
import { SaveControls } from "./save-controls";
import { kindLabel } from "@/lib/bridge/matches";
import { pageLanguage, type Translate } from "@/lib/i18n/page";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Opportunities | BVCITS",
  robots: { index: false, follow: false },
};

/** Postgres reports an absent table this way; 0006 has not been applied yet. */
const TABLE_MISSING = "PGRST205";

type DateFormat = Intl.DateTimeFormat;
const dateFormat = (loc: string): DateFormat => new Intl.DateTimeFormat(loc, {
  timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
});

function linkCheckLabel(lastCheckedAt: string | null, result: unknown, t: Translate, checkedDate: DateFormat): string {
  if (!lastCheckedAt || Number.isNaN(Date.parse(lastCheckedAt))) return t("Awaiting first check", "మొదటి తనిఖీ కోసం వేచి ఉంది", "पहली जाँच बाकी");
  const label = result === "ok" ? t("Link checked", "లింక్ తనిఖీ చేయబడింది", "लिंक जाँचा गया") : t("Check inconclusive", "తనిఖీ అస్పష్టం", "जाँच अनिर्णायक");
  return `${label} ${checkedDate.format(new Date(lastCheckedAt))} IST`;
}

/** Signals store machine timestamps; show moderators the same IST format as the rest of the card. */
function readableSignal(signal: string, checkedDate: DateFormat): string {
  const match = /^(Registration cutoff: )(.+)$/.exec(signal);
  if (!match || Number.isNaN(Date.parse(match[2]))) return signal;
  return `${match[1]}${checkedDate.format(new Date(match[2]))} IST`;
}

function deadlineTone(days: number | null): string {
  if (days === null || days > 7) return "text-ink-soft";
  return days <= 3 ? "text-maroon font-semibold" : "text-amber-800 font-semibold";
}

function deadlineLabel(deadline: string | null, days: number | null, t: Translate): string {
  if (!deadline || days === null) return t("No stated deadline", "గడువు పేర్కొనలేదు", "कोई अंतिम तिथि नहीं दी गई");
  if (days < 0) return t("Closed", "ముగిసింది", "बंद");
  if (days === 0) return t("Closes today", "ఈరోజు ముగుస్తుంది", "आज बंद होगा");
  if (days === 1) return t("Closes tomorrow", "రేపు ముగుస్తుంది", "कल बंद होगा");
  return t(`Closes in ${days} days`, `${days} రోజుల్లో ముగుస్తుంది`, `${days} दिनों में बंद होगा`);
}

function FitBadge({ fit, t }: { fit: ProfileFit; t: Translate }) {
  if (fit.percent === null) return null;
  const hasSkills = fit.matchedSkills.length + fit.missingSkills.length > 0;
  const hasPreferences = fit.matchedPreferences.length + fit.unmatchedPreferences.length > 0;
  const factors = [hasSkills, hasPreferences, fit.departmentMatches, fit.yearMatches !== null].filter(Boolean);
  const label = factors.length > 1 ? t("Profile fit", "ప్రొఫైల్ సరిపోలిక", "प्रोफ़ाइल मेल") : hasSkills ? t("Skill fit", "నైపుణ్య సరిపోలిక", "कौशल मेल")
    : hasPreferences ? t("Preference fit", "ఆసక్తుల సరిపోలిక", "पसंद मेल") : t("Topic fit", "అంశ సరిపోలిక", "विषय मेल");
  return (
    <div className="col-start-2 row-start-1 w-24 text-right text-ink sm:row-span-2">
      <span className="block text-2xl font-bold leading-none tabular-nums">{fit.percent}%</span>
      <span className="text-xs font-semibold">{label}</span>
      <div aria-hidden className="mt-1 h-1.5 rounded-full bg-surface-form">
        <div className="h-full rounded-full bg-gold" style={{ width: `${fit.percent}%` }} />
      </div>
    </div>
  );
}

function FitDetails({ fit, department, t }: { fit: ProfileFit; department: string | null; t: Translate }) {
  const topics = fit.departmentMatches;
  return (
    <div className="mt-3 space-y-1 border-l-2 border-gold pl-3 text-sm text-ink">
      {fit.percent === null && <p className="text-ink-soft">{t("Too little information to estimate fit.", "సరిపోలికను అంచనా వేయడానికి సమాచారం సరిపోదు.", "मेल का अनुमान लगाने के लिए जानकारी कम है।")}</p>}
      {topics && (
        <p>
          {topics.length ? (
            <><strong>{department} {t("topics", "అంశాలు", "विषय")}</strong> · {topics.slice(0, 3).join(", ")}</>
          ) : t(`No shared ${department} topics found.`, `${department} అంశాలు ఏవీ సరిపోలలేదు.`, `${department} के कोई साझा विषय नहीं मिले।`)}
        </p>
      )}
      {fit.yearMatches !== null && (
        <p className={fit.yearMatches ? "text-emerald-800" : "font-semibold text-maroon"}>
          {fit.yearMatches ? t("Your study year matches.", "మీ చదువు సంవత్సరం సరిపోతుంది.", "आपका अध्ययन वर्ष मेल खाता है।")
            : t("The listing mentions a different study year.", "ఈ ప్రకటనలో వేరే సంవత్సరం పేర్కొన్నారు.", "इस सूची में दूसरा अध्ययन वर्ष लिखा है।")}
        </p>
      )}
      {fit.matchedSkills.length > 0 && (
        <p className="text-emerald-800"><strong>{t("Skills matched", "సరిపోలిన నైపుణ్యాలు", "मिलते कौशल")}</strong> · {fit.matchedSkills.join(", ")}</p>
      )}
      {fit.missingSkills.length > 0 && (
        <p><strong>{t("Skills absent from your profile", "మీ ప్రొఫైల్‌లో లేని నైపుణ్యాలు", "आपकी प्रोफ़ाइल में नहीं हैं ये कौशल")}</strong> · {fit.missingSkills.join(", ")}</p>
      )}
      {fit.matchedPreferences.length > 0 && (
        <p><strong>{t("Preferences matched", "సరిపోలిన ఆసక్తులు", "मिलती पसंद")}</strong> · {fit.matchedPreferences.join(", ")}</p>
      )}
      {fit.unmatchedPreferences.length > 0 && (
        <p><strong>{t("No match found", "సరిపోలలేదు", "कोई मेल नहीं")}</strong> · {fit.unmatchedPreferences.join(", ")}</p>
      )}
    </div>
  );
}

function FitExplanation({ t }: { t: Translate }) {
  const w = FIT_WEIGHTS;
  return (
    <details className="mt-2 text-sm text-ink-soft">
      <summary className="w-fit cursor-pointer font-medium text-ink">{t("How fit is calculated", "సరిపోలిక ఎలా లెక్కిస్తారు", "मेल की गणना कैसे होती है")}</summary>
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

  return (
    <div lang={lang} className="space-y-5">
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
              className="rounded-lg border border-surface-border bg-white px-3 py-2 text-sm font-semibold text-ink hover:border-gold"
            >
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

      <nav aria-label={t("Filter by type", "రకం ప్రకారం వడపోత", "प्रकार से छाँटें")} className="flex flex-wrap gap-2">
        {[null, ...OPPORTUNITY_KINDS].map((kind) => (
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
        ))}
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
        <ul className="space-y-4">
          {ranked.map(({ opportunity, score }) => {
            const days = daysUntil(opportunity.deadline, now);
            const savedStatus = savedByOpportunity.get(opportunity.id) ?? null;

            return (
              <li
                key={opportunity.id}
                className="rounded-xl border border-surface-border bg-white p-4 shadow-card [overflow-wrap:anywhere] sm:p-5"
              >
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-navy/5 px-2 py-0.5 text-xs font-semibold text-navy">
                      {kindLabel(opportunity.kind, lang)}
                    </span>
                    {opportunity.sourceTier === "official" ? (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                        {t("Official source", "అధికారిక మూలం", "आधिकारिक स्रोत")}
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                        {t("External listing", "బాహ్య ప్రకటన", "बाहरी सूची")}
                      </span>
                    )}
                    {Number.isFinite(Date.parse(opportunity.discoveredAt)) && istDate(new Date(opportunity.discoveredAt)) === today && (
                      <span className="text-xs font-semibold text-gold-800">{t("Added today", "ఈరోజు జోడించబడింది", "आज जोड़ा गया")}</span>
                    )}
                    {opportunity.corroborations > 1 && (
                      <span
                        className="rounded-full bg-navy/5 px-2 py-0.5 text-xs font-semibold text-navy"
                        title={t("This listing was found on more than one independent source", "ఈ ప్రకటన ఒకటి కంటే ఎక్కువ స్వతంత్ర మూలాల్లో కనిపించింది", "यह सूची एक से अधिक स्वतंत्र स्रोतों पर मिली")}
                      >
                        {t(`Seen on ${opportunity.corroborations} sources`, `${opportunity.corroborations} మూలాల్లో కనిపించింది`, `${opportunity.corroborations} स्रोतों पर दिखा`)}
                      </span>
                    )}
                    {canModerate && opportunity.status !== "verified" && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700">
                        {opportunity.status}
                      </span>
                    )}
                  </div>
                  {isStudent && <FitBadge fit={score.fit} t={t} />}
                  <div className="col-span-full sm:col-span-1 sm:col-start-1">
                    <h2 className="text-lg font-bold leading-snug text-ink">{opportunity.title}</h2>
                    <p className="mt-1 text-sm text-ink-soft">
                      {opportunity.organization}
                      {opportunity.location && ` · ${opportunity.location}`}
                      {opportunity.workMode && ` · ${opportunity.workMode}`}
                    </p>
                  </div>
                </div>

                {opportunity.description && (
                  <p className="mt-3 line-clamp-2 text-sm text-ink-soft">{opportunity.description}</p>
                )}

                {isStudent && <FitDetails fit={score.fit} department={user.department} t={t} />}

                {!skillCount && opportunity.skills.length > 0 && (
                  <p className="mt-2 text-sm text-ink-soft">
                    <strong>{t("Listed skills", "పేర్కొన్న నైపుణ్యాలు", "बताए गए कौशल")}</strong> · {opportunity.skills.join(", ")}
                  </p>
                )}

                {opportunity.eligibility && (
                  <details className="mt-2 text-sm text-ink-soft">
                    <summary className="w-fit cursor-pointer font-medium text-ink">{t("Eligibility", "అర్హత", "पात्रता")}</summary>
                    <p className="mt-1">{opportunity.eligibility}</p>
                  </details>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-surface-border pt-3">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-soft">
                    <span className={deadlineTone(days)}>
                      {opportunity.closesAt
                        ? `${t("Closes", "ముగింపు", "अंतिम तिथि")} ${checkedDate.format(new Date(opportunity.closesAt))} IST`
                        : deadlineLabel(opportunity.deadline, days, t)}
                    </span>
                    <span>{linkCheckLabel(opportunity.lastCheckedAt, checks.get(opportunity.id), t, checkedDate)}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!savesResult.error && (
                      <SaveControls opportunityId={opportunity.id} savedStatus={savedStatus} lang={lang} />
                    )}
                    <a
                      href={opportunity.applyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={t(`Apply for ${opportunity.title} at ${opportunity.organization} (opens in new tab)`, `${opportunity.organization} లో ${opportunity.title} కోసం దరఖాస్తు (కొత్త ట్యాబ్‌లో)`, `${opportunity.organization} में ${opportunity.title} के लिए आवेदन (नए टैब में)`)}
                      className="rounded-lg bg-gold px-4 py-2 text-sm font-bold text-ink transition hover:bg-gold-500"
                    >
                      {t("Apply", "దరఖాస్తు", "आवेदन")} <span aria-hidden>↗</span>
                    </a>
                  </div>
                </div>

                {canModerate && opportunity.signals.length > 0 && (
                  <p className="mt-3 border-t border-surface-border pt-2 text-xs text-ink-muted">
                    {t("Verifier notes", "తనిఖీ గమనికలు", "जाँच टिप्पणियाँ")}: {opportunity.signals.map(signal => readableSignal(signal, checkedDate)).join(" · ")}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
