import Link from "next/link";
import {
  ArrowUpRight, BadgeCheck, BriefcaseBusiness, CalendarClock, ChevronDown,
  Globe2, Laptop, MapPin, Sparkles,
} from "lucide-react";
import { kindLabel, safeListing } from "@/backend/bridge/matches";
import { employerTarget } from "@/shared/opportunities/application";
import type { Lang } from "@/shared/bridge/shared";
import type { Translate } from "@/backend/i18n/page";
import { daysUntil, type OpportunityRecord, type WorkMode } from "@/backend/opportunities";
import type { ProfileFit } from "@/backend/opportunities/fit";
import { istDate } from "@/backend/opportunities/runs";
import type { TrackerStatus } from "@/shared/opportunities/tracker";
import { SaveControls } from "./save-controls";

interface CardProps {
  opportunity: OpportunityRecord;
  fit: ProfileFit | null;
  department: string | null;
  savedStatus?: TrackerStatus | null;
  canModerate: boolean;
  local: boolean;
  attempted: boolean;
  check: unknown;
  now: Date;
  checkedDate: Intl.DateTimeFormat;
  lang: Lang;
  t: Translate;
}

const workModes: Record<WorkMode, [string, string, string]> = {
  onsite: ["On-site", "కార్యాలయంలో", "ऑफिस में"],
  remote: ["Remote", "రిమోట్", "रिमोट"],
  hybrid: ["Hybrid", "హైబ్రిడ్", "हाइब्रिड"],
};

// A stable local monogram keeps the same employer recognizable across filters.
const tileColors = [
  "bg-rose-100 text-rose-900", "bg-indigo-100 text-indigo-800",
  "bg-orange-100 text-orange-900", "bg-sky-100 text-sky-900",
  "bg-teal-100 text-teal-900", "bg-violet-100 text-violet-900", "bg-amber-100 text-amber-900",
];

function OrganizationMark({ name }: { name: string }) {
  const words = name.match(/[\p{L}\p{N}]+/gu) ?? [];
  const initials = words.slice(0, 2).map(word => Array.from(word)[0]).join("").toUpperCase();
  const color = Array.from(name).reduce((sum, char) => sum + char.charCodeAt(0), 0) % tileColors.length;
  return (
    <span aria-hidden className={`grid size-11 shrink-0 place-items-center rounded-xl font-display text-lg font-extrabold tracking-tight sm:size-12 ${tileColors[color]}`}>
      {initials || <BriefcaseBusiness size={22} />}
    </span>
  );
}

function linkCheckLabel(lastCheckedAt: string | null, result: unknown, t: Translate, checkedDate: Intl.DateTimeFormat): string {
  if (!lastCheckedAt || Number.isNaN(Date.parse(lastCheckedAt))) return t("Awaiting first check", "మొదటి తనిఖీ కోసం వేచి ఉంది", "पहली जाँच बाकी");
  const label = result === "ok" ? t("Link checked", "లింక్ తనిఖీ చేయబడింది", "लिंक जाँचा गया") : t("Check inconclusive", "తనిఖీ అస్పష్టం", "जाँच अनिर्णायक");
  return `${label} ${checkedDate.format(new Date(lastCheckedAt))} IST`;
}

/** Signals store machine timestamps; show moderators the same IST format as the rest of the card. */
function readableSignal(signal: string, checkedDate: Intl.DateTimeFormat): string {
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
    <div className="flex max-w-[5.5rem] shrink-0 flex-col items-center gap-1 text-center">
      <span className="relative grid size-12 place-items-center text-[13px] font-bold tabular-nums text-ink">
        <svg aria-hidden viewBox="0 0 48 48" className="absolute inset-0 -rotate-90" fill="none" strokeWidth="4">
          <circle cx="24" cy="24" r="21" className="stroke-stone-100" />
          {fit.percent > 0 && (
            <circle cx="24" cy="24" r="21" pathLength="100" strokeDasharray={`${fit.percent} 100`}
              strokeLinecap="round" className={fit.percent >= 60 ? "stroke-emerald-600" : "stroke-gold-600"} />
          )}
        </svg>
        {fit.percent}%
      </span>
      <span className="text-xs font-medium leading-tight text-stone-600">{label}</span>
    </div>
  );
}

function FitDetails({ fit, department, t }: { fit: ProfileFit; department: string | null; t: Translate }) {
  const topics = fit.departmentMatches;
  return (
    <div className="space-y-1.5 border-l-2 border-gold pl-3 text-sm text-stone-700">
      {fit.percent === null && <p className="text-ink-soft">{t("Too little information to estimate fit.", "సరిపోలికను అంచనా వేయడానికి సమాచారం సరిపోదు.", "मेल का अनुमान लगाने के लिए जानकारी कम है।")}</p>}
      {topics && (
        <p>
          {topics.length ? (
            <><strong>{department} {t("topics", "అంశాలు", "विषय")}</strong> · {topics.slice(0, 3).join(", ")}</>
          ) : t(`No shared ${department} topics found.`, `${department} అంశాలు ఏవీ సరిపోలలేదు.`, `${department} के कोई साझा विषय नहीं मिले।`)}
        </p>
      )}
      {fit.yearMatches && <p className="text-emerald-800">{t("Your study year matches.", "మీ చదువు సంవత్సరం సరిపోతుంది.", "आपका अध्ययन वर्ष मेल खाता है।")}</p>}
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

export function OpportunityCard({
  opportunity, fit, department, savedStatus, canModerate, local, attempted, check, now, checkedDate, lang, t,
}: CardProps) {
  const { title, organization, workMode, location, closesAt, deadline } = opportunity;
  const days = daysUntil(deadline, now);
  const official = opportunity.sourceTier === "official";
  const addedToday = Number.isFinite(Date.parse(opportunity.discoveredAt))
    && istDate(new Date(opportunity.discoveredAt)) === istDate(now);
  const closed = (days !== null && days < 0) || (closesAt && Date.parse(closesAt) <= now.getTime());
  const canApply = !closed && opportunity.status === "verified" && check !== "expired" && check !== "gone";
  const timing = closed ? t("Closed", "ముగిసింది", "बंद") : closesAt
    ? `${t("Closes", "ముగింపు", "अंतिम तिथि")} ${checkedDate.format(new Date(closesAt))} IST`
    : deadlineLabel(deadline, days, t);
  const started = savedStatus && savedStatus !== "saved";
  const assist = !!fit && canApply && !started && (opportunity.kind === "job" || opportunity.kind === "internship") && safeListing(opportunity.applyUrl);
  const automatic = assist && local && employerTarget(opportunity);
  const action = canApply && !started && !attempted ? t("Apply now", "దరఖాస్తు", "आवेदन करें") : t("View listing", "ప్రకటన చూడండి", "विवरण देखें");
  const headingId = "opportunity-" + opportunity.id;

  return (
    <li className="flex min-w-0 flex-col rounded-2xl border border-surface-border bg-white p-4 shadow-sm motion-safe:transition-shadow hover:shadow-card focus-within:shadow-card sm:p-5">
      <div className="flex items-start gap-3">
        <OrganizationMark name={organization} />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold leading-snug text-ink">{organization}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium">
            {official ? (
              <span className="inline-flex items-center gap-1 text-emerald-800">
                <BadgeCheck aria-hidden size={16} className="shrink-0 fill-emerald-700 text-white" />
                {t("Official source", "అధికారిక మూలం", "आधिकारिक स्रोत")}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-stone-600">
                <Globe2 aria-hidden size={14} className="shrink-0" />
                {t("External listing", "బాహ్య ప్రకటన", "बाहरी सूची")}
              </span>
            )}
            {addedToday && <span className="font-semibold text-gold-800">{t("Added today", "ఈరోజు జోడించబడింది", "आज जोड़ा गया")}</span>}
            {canModerate && opportunity.status !== "verified" && (
              <span className="rounded bg-amber-100 px-2 py-0.5 font-semibold text-amber-900">{opportunity.status}</span>
            )}
          </div>
        </div>
        {fit && <FitBadge fit={fit} t={t} />}
      </div>

      <h2 id={headingId} className="mt-2 text-lg font-extrabold leading-snug tracking-tight text-ink sm:text-xl">{title}</h2>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] font-medium text-stone-700 sm:text-sm">
        <span className="inline-flex items-center gap-1.5">
          <BriefcaseBusiness aria-hidden size={16} className="shrink-0 text-stone-500" />
          {kindLabel(opportunity.kind, lang)}
        </span>
        {location && (
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <MapPin aria-hidden size={16} className="shrink-0 text-stone-500" />
            {location}
          </span>
        )}
        {workMode && (
          <span className="inline-flex items-center gap-1.5">
            <Laptop aria-hidden size={16} className="shrink-0 text-stone-500" />
            {t(...workModes[workMode])}
          </span>
        )}
      </div>
      {fit?.yearMatches === false && (
        <p className="mt-2 text-sm font-semibold text-maroon">
          {t("The listing mentions a different study year.", "ఈ ప్రకటనలో వేరే సంవత్సరం పేర్కొన్నారు.", "इस सूची में दूसरा अध्ययन वर्ष लिखा है।")}
        </p>
      )}

      <details className="group mt-auto pt-1 text-sm">
        <summary aria-describedby={headingId} className="flex min-h-11 cursor-pointer list-none flex-wrap items-center justify-between gap-x-2 gap-y-1 py-2 [&::-webkit-details-marker]:hidden">
          <span className={`inline-flex items-center gap-1.5 text-[13px] ${deadlineTone(days)}`}>
            <CalendarClock aria-hidden size={16} className="shrink-0" />
            {timing}
          </span>
          <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-ink group-hover:underline">
            <span className="group-open:hidden">{t("View details", "వివరాలు చూడండి", "विवरण देखें")}</span>
            <span className="hidden group-open:inline">{t("Hide details", "వివరాలు దాచండి", "विवरण छिपाएँ")}</span>
            <ChevronDown aria-hidden size={16} className="group-open:rotate-180 motion-safe:transition-transform" />
          </span>
        </summary>
        <div className="space-y-3 pb-4 pt-1 leading-relaxed text-stone-700">
          {opportunity.eligibility && (
            <p><strong>{t("Eligibility", "అర్హత", "पात्रता")}</strong> · {opportunity.eligibility}</p>
          )}
          {opportunity.skills.length > 0 && (!fit || !(fit.matchedSkills.length + fit.missingSkills.length)) && (
            <p><strong>{t("Listed skills", "పేర్కొన్న నైపుణ్యాలు", "बताए गए कौशल")}</strong> · {opportunity.skills.join(", ")}</p>
          )}
          {fit && <FitDetails fit={fit} department={department} t={t} />}
          {opportunity.description && <p className="whitespace-pre-line">{opportunity.description}</p>}
          <p className="text-xs text-stone-600">
            {opportunity.corroborations > 1 && t(`Seen on ${opportunity.corroborations} sources`, `${opportunity.corroborations} మూలాల్లో కనిపించింది`, `${opportunity.corroborations} स्रोतों पर दिखा`) + " · "}
            {linkCheckLabel(opportunity.lastCheckedAt, check, t, checkedDate)}
          </p>
        </div>
      </details>

      <div className="flex flex-wrap items-center gap-2 border-t border-surface-border pt-3.5 sm:gap-2.5">
        {savedStatus !== undefined && <SaveControls opportunityId={opportunity.id} savedStatus={savedStatus} lang={lang} compact={assist} />}
        {assist && (
          <Link href={`/dashboard/opportunities/${opportunity.id}/apply`} prefetch={false} aria-describedby={headingId}
            className="inline-flex min-h-11 min-w-[6rem] flex-1 items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-1.5 py-2 text-center text-[13px] font-bold text-ink hover:border-gold-600 hover:bg-gold-50 motion-safe:transition-colors sm:text-sm">
            <Sparkles aria-hidden size={17} className="shrink-0 text-gold-800" />
            {attempted ? t("Check status", "స్థితి చూడండి", "स्थिति देखें")
              : automatic ? t("AI Auto Apply", "AI ఆటో అప్లై", "AI ऑटो अप्लाई") : t("AI draft", "AI ముసాయిదా", "AI ड्राफ़्ट")}
          </Link>
        )}
        <a
          href={opportunity.applyUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 min-w-[6rem] flex-1 items-center justify-center gap-1 rounded-xl bg-gold px-1.5 py-2 text-center text-sm font-bold text-ink hover:bg-gold-500 active:bg-gold-600 motion-safe:transition-colors sm:gap-2"
        >
          {action}
          <ArrowUpRight aria-hidden size={18} strokeWidth={2.4} className="shrink-0" />
          <span className="sr-only">
            {t(` for ${title} at ${organization} (opens in a new tab)`, ` · ${organization} · ${title} (కొత్త ట్యాబ్‌లో)`, ` · ${organization} · ${title} (नए टैब में)`)}
          </span>
        </a>
      </div>
      {canModerate && opportunity.signals.length > 0 && (
        <p className="mt-3 border-t border-surface-border pt-2 text-xs text-stone-600">
          {t("Verifier notes", "తనిఖీ గమనికలు", "जाँच टिप्पणियाँ")} · {opportunity.signals.map(signal => readableSignal(signal, checkedDate)).join(" · ")}
        </p>
      )}
    </li>
  );
}
