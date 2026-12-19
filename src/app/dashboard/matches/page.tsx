import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { Listen } from "@/frontend/components/bridge/Listen";
import { createClient, getSessionUser } from "@/backend/auth/server";
import { requireBridgePage, bridgeLang } from "@/backend/bridge/server";
import { tri } from "@/shared/bridge/shared";
import { dueLabel, kindLabel, matchReasons, rankedMatches, sampleProfile } from "@/backend/bridge/matches";
import { OPPORTUNITY_COLUMNS } from "@/backend/opportunities/records";
import { OPPORTUNITY_KINDS, isOpportunityKind } from "@/shared/opportunities/types";
import { daysUntil } from "@/backend/opportunities/score";
import { istDate } from "@/backend/opportunities/runs";
import { resumeSkillSet } from "@/shared/resume/gap";
import { sanitizeSections } from "@/shared/resume/types";
import { redirect } from "next/navigation";

type Params = { student?: string; kind?: string };

export default async function MatchesPage({ searchParams }: { searchParams: Promise<Params> }) {
  const actor = await requireBridgePage();
  const [lang, db, params] = await Promise.all([bridgeLang(), createClient(), searchParams]);
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const student = actor.role === "student";
  // A student's own ranked matches are the Opportunities page; this page compares sample profiles.
  if (student) redirect("/dashboard/opportunities");
  const kind = isOpportunityKind(params.kind) ? params.kind : null;
  const now = new Date();
  let listings = db.from("opportunities").select(`${OPPORTUNITY_COLUMNS}, last_check_result, retired_at`)
    .eq("status", "verified").is("retired_at", null)
    .or(`deadline.is.null,deadline.gte.${istDate(now)}`)
    .or("last_check_result.is.null,last_check_result.not.in.(gone,expired)");
  if (kind) listings = listings.eq("kind", kind);

  // A demo selection never becomes a database identifier.
  const [rows, user, resume] = await Promise.all([
    listings.order("discovered_at", { ascending: false }).limit(300),
    student ? getSessionUser() : null,
    student ? db.from("resumes").select("sections").eq("student_id", actor.id)
      .order("updated_at", { ascending: false }).limit(1).maybeSingle() : null,
  ]);
  const demo = params.student === "hardware" ? "hardware" : "web";
  const name = student ? actor.name : demo === "hardware" ? "Sai V" : "Ananya K";
  const profile = student ? {
    department: actor.department ?? user?.department ?? null,
    studyYear: user?.studyYear,
    preferences: user?.opportunityPreferences,
    resumeSkills: resumeSkillSet(sanitizeSections(resume?.data?.sections)),
  } : sampleProfile(demo);
  const skills = [...new Set([...(profile.preferences?.skills ?? []), ...(profile.resumeSkills ?? [])])];
  const interests = [...(profile.preferences?.interests ?? []), ...(profile.preferences?.preferredKinds ?? []).filter(isOpportunityKind).map(k => kindLabel(k, lang))];
  const ranked = rankedMatches(rows.data ?? [], profile, now);
  const heading = t(`Opportunities for ${name}`, `${name} కోసం అవకాశాలు`, `${name} के लिए अवसर`);
  const skillLabel = t("Skills", "నైపుణ్యాలు", "कौशल");
  const interestLabel = t("Interests", "ఆసక్తులు", "रुचियाँ");
  const fitLabel = t("Fit", "సరిపోలిక", "मेल");
  const yearLabel = t("Year", "సంవత్సరం", "वर्ष");

  return (
    <div lang={lang} className="max-w-5xl space-y-5 [overflow-wrap:anywhere]">
      <header>
        <h1 className="text-2xl font-bold">{heading}</h1>
        <p className="mt-1 text-ink-soft">
          {t("Ranked by profile fit. Check eligibility with the organiser.",
            "ప్రొఫైల్‌కు సరిపోయే క్రమంలో చూపబడతాయి. అర్హతను నిర్వాహకులతో నిర్ధారించుకోండి.",
            "प्रोफ़ाइल से मेल के अनुसार क्रम। पात्रता आयोजक से जाँचें।")}
        </p>
      </header>
      <form className="flex flex-wrap items-end gap-3">
        {!student && (
          <label className="grid min-w-0 gap-1 font-semibold">
            {t("Sample student", "నమూనా విద్యార్థి", "नमूना विद्यार्थी")}
            <select key={demo} name="student" defaultValue={demo} className="min-w-0 rounded-lg border border-surface-border bg-white p-3 font-normal">
              <option value="web">Ananya K · CSE · {yearLabel} 3</option>
              <option value="hardware">Sai V · ECE · {yearLabel} 2</option>
            </select>
          </label>
        )}
        <label className="grid min-w-0 gap-1 font-semibold">
          {t("Type", "రకం", "प्रकार")}
          <select key={kind} name="kind" defaultValue={kind ?? ""} className="min-w-0 rounded-lg border border-surface-border bg-white p-3 font-normal">
            <option value="">{t("All opportunities", "అన్ని అవకాశాలు", "सभी अवसर")}</option>
            {OPPORTUNITY_KINDS.map(k => <option key={k} value={k}>{kindLabel(k, lang)}</option>)}
          </select>
        </label>
        <button className="btn-primary">{t("Show matches", "సరిపోలికలు చూపండి", "मिलान दिखाएँ")}</button>
      </form>
      <section className="space-y-2 rounded-xl border border-surface-border bg-white p-5">
        <p><strong>{skillLabel}</strong> · {skills.join(", ") || "—"}</p>
        <p><strong>{interestLabel}</strong> · {interests.join(", ") || "—"}</p>
        {resume?.error && <p role="alert">{t("Saved résumé skills could not be loaded.", "రెజ్యూమే నైపుణ్యాలు అందుబాటులో లేవు.", "रिज़्यूमे के कौशल लोड नहीं हुए।")}</p>}
        <div className="flex flex-wrap items-center gap-4">
          <Listen lang={lang} text={`${heading}. ${skillLabel}. ${skills.join(", ")}. ${interestLabel}. ${interests.join(", ")}.`} />
          {student && <>
            <Link href="/dashboard/profile#preferences" className="font-semibold underline">{t("Edit preferences", "ప్రాధాన్యాలు మార్చండి", "पसंद बदलें")}</Link>
            <Link href="/dashboard/alerts" className="font-semibold underline">{t("Deadline alerts", "గడువు హెచ్చరికలు", "अंतिम तिथि अलर्ट")}</Link>
          </>}
        </div>
      </section>
      {rows.error ? (
        <p role="alert">{t("Could not load listings. Please retry.", "అవకాశాలు లోడ్ కాలేదు. మళ్లీ ప్రయత్నించండి.", "अवसर लोड नहीं हुए। फिर प्रयास करें।")}</p>
      ) : !ranked.length ? (
        <p>{t("No verified openings match this filter yet.", "ఈ రకంలో ధృవీకరించిన అవకాశాలు ఇంకా లేవు.", "इस श्रेणी में अभी कोई सत्यापित अवसर नहीं है।")}</p>
      ) : (
        <ol className="divide-y divide-surface-border rounded-xl border border-surface-border bg-white shadow-card">
          {ranked.map(({ opportunity, score }, index) => {
            const { title, organization, applyUrl, deadline, closesAt } = opportunity;
            const { fit } = score;
            const reasons = matchReasons(opportunity, fit, lang);
            const fitText = fit.percent === null ? t("Unscored", "స్కోరు లేదు", "स्कोर उपलब्ध नहीं") : `${fitLabel} ${fit.percent}/100`;
            const due = deadline || closesAt ? dueLabel(deadline ?? "", lang, closesAt)
              : t("No deadline listed", "గడువు పేర్కొనలేదు", "अंतिम तिथि नहीं दी गई");
            const days = daysUntil(deadline, now);
            return (
              <li key={opportunity.id} className="flex gap-3 p-4 sm:gap-6 sm:p-6">
                <span aria-hidden className="text-xl font-bold text-ink-soft">{index + 1}</span>
                <article className="min-w-0 flex-1 space-y-3">
                  <div>
                    <h2 className="text-lg font-semibold">{title}</h2>
                    <p className="text-sm text-ink-soft">{organization} · {kindLabel(opportunity.kind, lang)} · {new URL(applyUrl).hostname}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <strong className="rounded-full bg-amber-100 px-3 py-1 text-amber-950">{fitText}</strong>
                    <span className={days !== null && days <= 3 ? "font-semibold text-maroon" : ""}>{due}</span>
                  </div>
                  <ul className="list-disc space-y-1 pl-5 text-sm">
                    {reasons.map(reason => <li key={reason}>{reason}</li>)}
                  </ul>
                  <div className="flex flex-wrap items-center gap-3">
                    <a href={applyUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-surface-border px-4 py-2.5 font-semibold hover:bg-amber-50">
                      <ExternalLink size={16} aria-hidden />{t("Open listing", "వివరాలు చూడండి", "विवरण खोलें")}
                      <span className="sr-only">{title}</span>
                    </a>
                    <Listen lang={lang} text={[title, organization, fitText, due, ...reasons].join(". ")} />
                  </div>
                </article>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
