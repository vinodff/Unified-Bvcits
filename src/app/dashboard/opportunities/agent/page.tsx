import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getSessionUser, getServiceClient } from "@/backend/auth/server";
import { can } from "@/shared/auth/roles";
import { istDate, listRuns, listDailyStats, type OpportunityRun } from "@/backend/opportunities/runs";
import { isOpportunityKind, type OpportunityKind } from "@/shared/opportunities/types";
import {
  Sparkles,
  BarChart3,
  Briefcase,
  Archive,
  Clock,
  Globe,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
} from "@/frontend/components/ui/icons";
import { SectionCard, StatTile, Chip, EmptyState, ProgressBar, type Tone } from "@/frontend/components/dashboard/ui";
import { RunNowButton } from "./run-button";
import { kindLabel } from "@/backend/bridge/matches";
import { pageLanguage, type Translate } from "@/backend/i18n/page";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Opportunities Agent | BVCITS",
  robots: { index: false, follow: false },
};

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function formatDateTime(iso: string, loc: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(loc, {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** "Today" / "Yesterday" / "Mon 02 Sep" — the day-wise report's row label. */
function dayLabel(day: string, todayIso: string, yesterdayIso: string, t: Translate, loc: string): string {
  if (day === todayIso) return t("Today", "ఈరోజు", "आज");
  if (day === yesterdayIso) return t("Yesterday", "నిన్న", "कल");
  return new Date(day).toLocaleDateString(loc, { weekday: "short", day: "2-digit", month: "short" });
}

function runStatus(status: OpportunityRun["status"], t: Translate): string {
  return { success: t("success", "విజయవంతం", "सफल"), failed: t("failed", "విఫలం", "विफल"),
    partial: t("partial", "పాక్షికం", "आंशिक"), running: t("running", "జరుగుతోంది", "चल रहा है") }[status] ?? status;
}

function runTone(status: OpportunityRun["status"]): Tone {
  if (status === "success") return "success";
  if (status === "failed") return "danger";
  if (status === "partial") return "warning";
  return "neutral";
}

export default async function OpportunitiesAgentPage() {
  const user = await getSessionUser();
  if (!user) return null;
  // `opportunity_runs` is service-role only (RLS enabled, no policies), so this
  // capability check IS the authorization boundary — same arrangement as
  // /dashboard/enquiries and /dashboard/users.
  if (!can(user.role, "opportunities.moderate")) notFound();
  const { lang, t, loc } = await pageLanguage();

  const supabase = getServiceClient();
  const todayIso = istDate();

  const [runsResult, statsResult, liveResult, retiredResult, foundResult] = await Promise.allSettled([
    listRuns(supabase, 20),
    listDailyStats(supabase, 7),
    supabase
      .from("opportunities")
      .select("id", { count: "exact", head: true })
      .eq("status", "verified")
      .or(`deadline.is.null,deadline.gte.${todayIso}`)
      .is("retired_at", null),
    supabase
      .from("opportunities")
      .select("id, title, apply_url, retired_at, retired_reason")
      .not("retired_at", "is", null)
      .order("retired_at", { ascending: false })
      .limit(8),
    supabase
      .from("opportunities")
      .select("id, title, organization, kind, apply_url, location, deadline, status, source_tier")
      .gte("discovered_at", `${todayIso}T00:00:00+05:30`)
      .eq("status", "verified")
      .is("retired_at", null)
      .order("kind"),
  ]);

  const runs = runsResult.status === "fulfilled" ? runsResult.value : [];
  const stats = statsResult.status === "fulfilled" ? statsResult.value : [];
  const liveCount = liveResult.status === "fulfilled" ? (liveResult.value.count ?? 0) : 0;
  const retiredRows =
    retiredResult.status === "fulfilled" ? (retiredResult.value.data ?? []) : [];

  interface FoundRow {
    id: string;
    title: string;
    organization: string;
    kind: string;
    apply_url: string;
    location: string | null;
    deadline: string | null;
    status: string;
    source_tier: string;
  }
  const foundRows: FoundRow[] =
    foundResult.status === "fulfilled" ? ((foundResult.value.data ?? []) as FoundRow[]) : [];

  // Grouped the way a student thinks about them — internships, jobs, hackathons —
  // not in database insertion order.
  const foundByKind = new Map<OpportunityKind, FoundRow[]>();
  for (const row of foundRows) {
    if (!isOpportunityKind(row.kind)) continue;
    const list = foundByKind.get(row.kind) ?? [];
    list.push(row);
    foundByKind.set(row.kind, list);
  }
  const KIND_ORDER: OpportunityKind[] = [
    "internship",
    "job",
    "hackathon",
    "competition",
    "scholarship",
    "fellowship",
    "ambassador",
    "event",
    "workshop",
    "webinar",
  ];
  const foundGroups = KIND_ORDER.filter((kind) => foundByKind.has(kind)).map((kind) => ({
    kind,
    rows: foundByKind.get(kind) as FoundRow[],
  }));

  const setupError =
    runsResult.status === "rejected"
      ? (runsResult.reason as Error).message
      : statsResult.status === "rejected"
        ? (statsResult.reason as Error).message
        : null;

  const today = stats.find(day => day.day === todayIso);
  const lastRun = runs[0];
  const peakDiscovered = Math.max(1, ...stats.map((s) => s.discovered + s.retired));

  const yesterdayIso = new Date(Date.now() + 5.5 * 3600_000 - 86_400_000).toISOString().slice(0, 10);

  return (
    <div lang={lang} className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-navy">
            <Sparkles className="h-6 w-6 text-crimson" />
            {t("Opportunities Agent", "అవకాశాల ఏజెంట్", "अवसर एजेंट")}
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            {t("Checks public boards daily at 8:30 am IST and revisits up to 40 older links per run.", "ప్రతిరోజు ఉదయం 8:30కి పబ్లిక్ బోర్డులను తనిఖీ చేసి, ప్రతిసారి 40 వరకు పాత లింక్‌లను మళ్ళీ చూస్తుంది.", "हर दिन सुबह 8:30 बजे सार्वजनिक बोर्ड जाँचता है और हर बार 40 तक पुराने लिंक दोबारा देखता है।")}{" "}
            <Link href="/dashboard/opportunities" className="font-semibold text-crimson hover:underline">
              {t("View the student feed", "విద్యార్థుల ఫీడ్ చూడండి", "विद्यार्थी फ़ीड देखें")}
            </Link>
          </p>
        </div>
        <RunNowButton lang={lang} />
      </div>

      {setupError && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          <p className="font-semibold">{t("The agent tables are not there yet.", "ఏజెంట్ పట్టికలు ఇంకా లేవు.", "एजेंट की तालिकाएँ अभी नहीं हैं।")}</p>
          <p className="mt-1">
            {t("Apply", "అమలు చేయండి:", "लागू करें:")} <code className="rounded bg-amber-100 px-1">0012_opportunity_agent.sql</code>{" "}
            {t("in the Supabase SQL editor, then reload this page.", "(Supabase SQL ఎడిటర్‌లో), తర్వాత పేజీని మళ్ళీ లోడ్ చేయండి.", "(Supabase SQL एडिटर में), फिर पेज दोबारा लोड करें।")}
          </p>
          <p className="mt-2 text-xs text-amber-800">{setupError}</p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          icon={<Briefcase className="h-5 w-5" />}
          label={t("Live opportunities", "ప్రస్తుత అవకాశాలు", "सक्रिय अवसर")}
          value={String(liveCount)}
          hint={t("verified and still open", "ధృవీకరించబడి ఇంకా తెరిచి ఉన్నవి", "सत्यापित और अभी खुले")}
          tone="success"
        />
        <StatTile
          icon={<BarChart3 className="h-5 w-5" />}
          label={t("Found today", "ఈరోజు కనుగొన్నవి", "आज मिले")}
          value={String(today?.discovered ?? 0)}
          hint={today ? t(`${today.verified} verified`, `${today.verified} ధృవీకరించబడ్డాయి`, `${today.verified} सत्यापित`) : undefined}
          delayMs={60}
        />
        <StatTile
          icon={<Archive className="h-5 w-5" />}
          label={t("Retired today", "ఈరోజు తొలగించినవి", "आज हटाए गए")}
          value={String(today?.retired ?? 0)}
          tone={(today?.retired ?? 0) > 0 ? "warning" : "neutral"}
          hint={t("no longer available", "ఇక అందుబాటులో లేవు", "अब उपलब्ध नहीं")}
          delayMs={120}
        />
        <StatTile
          icon={<Globe className="h-5 w-5" />}
          label={t("Sources searched", "శోధించిన మూలాలు", "खोजे गए स्रोत")}
          value={String(lastRun?.sources.length ?? 0)}
          hint={
            lastRun
              ? t(`${lastRun.pagesSearched} pages · ${lastRun.rechecked} links re-checked`, `${lastRun.pagesSearched} పేజీలు · ${lastRun.rechecked} లింక్‌లు మళ్ళీ తనిఖీ`, `${lastRun.pagesSearched} पेज · ${lastRun.rechecked} लिंक दोबारा जाँचे`)
              : t("never run", "ఇంకా నడవలేదు", "कभी नहीं चला")
          }
          tone={(lastRun?.sources.length ?? 0) > 0 ? "gold" : "neutral"}
          delayMs={180}
        />
      </div>

      <SectionCard title={t("Day by day", "రోజువారీ", "दिन-प्रतिदिन")} icon={<BarChart3 className="h-4 w-4" />}>
        {stats.length === 0 ? (
          <EmptyState icon={<BarChart3 className="h-8 w-8" />} text={t("No activity recorded yet.", "ఇంకా కార్యకలాపాలు నమోదు కాలేదు.", "अभी कोई गतिविधि दर्ज नहीं।")} />
        ) : (
          <ul className="space-y-3">
            {stats.map((day) => (
              <li key={day.day}>
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                  <span className="font-medium text-navy">
                    {dayLabel(day.day, todayIso, yesterdayIso, t, loc)}
                  </span>
                  <span className="text-xs text-ink-muted">
                    {t(`${day.discovered} found · ${day.verified} verified · ${day.retired} retired · ${day.rechecked} re-checked`,
                      `${day.discovered} కనుగొన్నవి · ${day.verified} ధృవీకరించినవి · ${day.retired} తొలగించినవి · ${day.rechecked} మళ్ళీ తనిఖీ`,
                      `${day.discovered} मिले · ${day.verified} सत्यापित · ${day.retired} हटाए · ${day.rechecked} दोबारा जाँचे`)}
                    {day.runs > 0 && ` · ${t(`${day.runs} run${day.runs === 1 ? "" : "s"}`, `${day.runs} సార్లు`, `${day.runs} बार`)}`}
                  </span>
                </div>
                <div className="mt-1.5">
                  <ProgressBar
                    percent={((day.discovered + day.retired) / peakDiscovered) * 100}
                    tone={day.retired > day.discovered ? "warning" : "gold"}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard
        // The run row is keyed to the IST day and reopened on a forced re-run,
        // so these accumulate across today's executions. "Today" is therefore
        // the accurate label — "this run" would undercount a second press.
        title={`${t("Opportunities found today", "ఈరోజు కనుగొన్న అవకాశాలు", "आज मिले अवसर")}${foundRows.length ? ` — ${foundRows.length}` : ""}`}
        icon={<Sparkles className="h-4 w-4" />}
        action={
          lastRun ? (
            <span className="text-xs text-ink-muted">{formatDateTime(lastRun.startedAt, loc)}</span>
          ) : undefined
        }
      >
        {foundGroups.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="h-8 w-8" />}
            text={
              foundResult.status === "rejected" || foundResult.value.error
                ? t("Could not load today’s listings.", "ఈరోజు అవకాశాలు లోడ్ కాలేదు.", "आज की सूचियाँ लोड नहीं हुईं।")
                : lastRun?.runDate === todayIso
                  ? t("No new verified listings today. See the run history for details.", "ఈరోజు కొత్తగా ధృవీకరించినవి లేవు. వివరాలకు రన్ చరిత్ర చూడండి.", "आज कोई नई सत्यापित सूची नहीं। विवरण के लिए रन इतिहास देखें।")
                  : t("Press Run now to search the web for new opportunities.", "కొత్త అవకాశాల కోసం ఇప్పుడే నడపండి నొక్కండి.", "नए अवसर खोजने के लिए अभी चलाएँ दबाएँ।")
            }
          />
        ) : (
          <div className="space-y-5">
            {foundGroups.map((group) => (
              <div key={group.kind}>
                <h3 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-crimson">
                  {kindLabel(group.kind, lang)}
                  <span className="rounded-full bg-surface-subtle px-2 py-0.5 text-[10px] text-ink-muted">
                    {group.rows.length}
                  </span>
                </h3>
                <ul className="space-y-2">
                  {group.rows.map((row) => (
                    <li
                      key={row.id}
                      className="rounded-lg border border-surface-border bg-surface-subtle px-3 py-2"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <a
                          href={row.apply_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-w-0 text-sm font-semibold text-navy hover:text-crimson hover:underline"
                        >
                          {row.title}
                          <ExternalLink className="ml-1 inline h-3 w-3 align-baseline" />
                        </a>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {row.status === "verified" ? (
                            <Chip tone="success">{t("published", "ప్రచురించబడింది", "प्रकाशित")}</Chip>
                          ) : (
                            <Chip tone="warning">{t("needs review", "సమీక్ష అవసరం", "समीक्षा ज़रूरी")}</Chip>
                          )}
                        </div>
                      </div>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        {row.organization}
                        {row.location && ` · ${row.location}`}
                        {row.deadline && ` · ${t("closes", "ముగింపు", "अंतिम तिथि")} ${row.deadline}`}
                        {" · "}
                        <span className="text-ink-faint">{hostOf(row.apply_url)}</span>
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard
        title={t("Where these opportunities came from", "ఈ అవకాశాలు ఎక్కడి నుండి వచ్చాయి", "ये अवसर कहाँ से आए")}
        icon={<Globe className="h-4 w-4" />}
        action={
          lastRun ? (
            <span className="text-xs text-ink-muted">{t("last run", "చివరి రన్", "पिछला रन")} · {formatDateTime(lastRun.startedAt, loc)}</span>
          ) : undefined
        }
      >
        {!lastRun || lastRun.sources.length === 0 ? (
          <EmptyState
            icon={<Globe className="h-8 w-8" />}
            text={
              lastRun
                ? t("The latest run has no new source results. See the run history for details.", "తాజా రన్‌లో కొత్త ఫలితాలు లేవు. వివరాలకు రన్ చరిత్ర చూడండి.", "पिछले रन में कोई नया परिणाम नहीं। विवरण के लिए रन इतिहास देखें।")
                : t("Press Run now to search career pages and job boards.", "కెరీర్ పేజీలు, ఉద్యోగ బోర్డులు శోధించడానికి ఇప్పుడే నడపండి నొక్కండి.", "करियर पेज और जॉब बोर्ड खोजने के लिए अभी चलाएँ दबाएँ।")
            }
          />
        ) : (
          <>
            <p className="mb-3 text-xs text-ink-muted">
              {t("Listing pages found on each site during the latest run and how many passed verification.", "తాజా రన్‌లో ప్రతి సైట్‌లో కనుగొన్న పేజీలు, వాటిలో ధృవీకరణ పొందినవి.", "पिछले रन में हर साइट पर मिले पेज और उनमें से कितने सत्यापित हुए।")}
            </p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {lastRun.sources.map((source) => (
                <li
                  key={source.host}
                  className="flex items-center justify-between gap-3 rounded-lg border border-surface-border bg-surface-subtle px-3 py-2"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-navy">{source.host}</span>
                    {source.plan && (
                      <span className="text-[10px] uppercase tracking-wide text-ink-faint">
                        {source.plan}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-right text-xs text-ink-muted">
                    <span className="block">{t(`${source.results} found`, `${source.results} కనుగొన్నవి`, `${source.results} मिले`)}</span>
                    {source.kept > 0 && (
                      <span className="block font-semibold text-emerald-700">{t(`${source.kept} published`, `${source.kept} ప్రచురించబడ్డాయి`, `${source.kept} प्रकाशित`)}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </SectionCard>

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard className="min-w-0" title={t("Recent runs", "ఇటీవలి రన్‌లు", "हाल के रन")} icon={<Clock className="h-4 w-4" />}>
          {runs.length === 0 ? (
            <EmptyState icon={<Clock className="h-8 w-8" />} text={t("The agent has not run yet.", "ఏజెంట్ ఇంకా నడవలేదు.", "एजेंट अभी नहीं चला।")} />
          ) : (
            <ul className="space-y-2">
              {runs.map((run) => (
                <li
                  key={run.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-surface-border bg-surface-subtle px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-navy">
                      {run.trigger === "cron" ? t("Scheduled run", "షెడ్యూల్ చేసిన రన్", "निर्धारित रन") : t("Manual run", "మాన్యువల్ రన్", "मैनुअल रन")}
                    </p>
                    <p className="truncate text-xs text-ink-muted">
                      {run.sources.length > 0
                        ? t(`${run.sources.length} source${run.sources.length === 1 ? "" : "s"} · ${run.pagesSearched} pages · `, `${run.sources.length} మూలాలు · ${run.pagesSearched} పేజీలు · `, `${run.sources.length} स्रोत · ${run.pagesSearched} पेज · `)
                        : ""}
                      {run.verified > 0 && t(`${run.verified} verified · `, `${run.verified} ధృవీకరించినవి · `, `${run.verified} सत्यापित · `)}
                      {t(`${run.rechecked} re-checked · ${run.retired} retired`, `${run.rechecked} మళ్ళీ తనిఖీ · ${run.retired} తొలగించినవి`, `${run.rechecked} दोबारा जाँचे · ${run.retired} हटाए`)}
                    </p>
                    {run.sources.length > 0 && (
                      <p className="mt-0.5 truncate text-[10px] text-ink-faint">
                        {run.sources.slice(0, 4).map((s) => s.host).join(" · ")}
                        {run.sources.length > 4 && ` +${run.sources.length - 4} ${t("more", "మరిన్ని", "और")}`}
                      </p>
                    )}
                    {run.error && <p className="mt-0.5 truncate text-[10px] text-red-600">{run.error}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-ink-muted">{formatDateTime(run.startedAt, loc)}</span>
                    <Chip tone={runTone(run.status)}>{runStatus(run.status, t)}</Chip>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard className="min-w-0" title={t("Recently retired", "ఇటీవల తొలగించినవి", "हाल में हटाए गए")} icon={<Archive className="h-4 w-4" />}>
          {retiredRows.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="h-8 w-8" />}
              text={t("Nothing has been retired — every published opportunity is still live.", "ఏదీ తొలగించలేదు — ప్రచురించిన అన్ని అవకాశాలు ఇంకా అందుబాటులో ఉన్నాయి.", "कुछ नहीं हटाया गया — हर प्रकाशित अवसर अभी उपलब्ध है।")}
            />
          ) : (
            <ul className="space-y-2">
              {retiredRows.map((row) => (
                <li
                  key={String(row.id)}
                  className="rounded-lg border border-surface-border bg-surface-subtle px-3 py-2"
                >
                  <p className="truncate text-sm font-medium text-navy">{String(row.title)}</p>
                  <p className="mt-0.5 flex items-start gap-1 text-xs text-ink-muted">
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-600" />
                    <span>{String(row.retired_reason ?? t("no reason recorded", "కారణం నమోదు కాలేదు", "कोई कारण दर्ज नहीं"))}</span>
                  </p>
                  <p className="mt-0.5 text-[10px] text-ink-faint">
                    {formatDateTime(String(row.retired_at), loc)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

    </div>
  );
}
